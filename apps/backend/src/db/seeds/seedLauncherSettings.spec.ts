import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asc, eq, sql } from 'drizzle-orm'
import { LAUNCHER_BASE_SETTINGS } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import seedLauncherSettings from './seedLauncherSettings'
import launcherSettingsTable from '../schema/independent/launcherSettings'
import settingsTable from '../schema/independent/settings'
import permissionGroupsTable from '../schema/permissionGroups'
import permissionsTable from '../schema/permissions'
import menuTable from '../schema/independent/menu'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

const MIGRATION = path.join(
  __dirname,
  '../migrations/20261210131721_launcher_settings/migration.sql',
)

// The data statements of the migration: everything after the generated CREATE TABLE
const migrationData = () =>
  readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .slice(1)
    .map((statement) => statement.trim())

// A database of its own: the spec fills and reads whole tables, and migrates without seeding like a fresh install
describe('seedLauncherSettings', () => {
  let isolated: IsolatedDatabase

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await isolated.stop()
  })

  const readSettings = () =>
    isolated.db
      .select({
        key: launcherSettingsTable.key,
        value: launcherSettingsTable.value,
      })
      .from(launcherSettingsTable)
      .orderBy(asc(launcherSettingsTable.position))
      .execute()

  const runMigrationData = async () => {
    for (const statement of migrationData()) {
      await isolated.db.execute(sql.raw(statement))
    }
  }

  it('leaves the table empty on a fresh database, as the seed fills it', async () => {
    await runMigrationData()

    expect(await readSettings()).toEqual([])
  })

  it('seeds the base settings in order', async () => {
    await seedLauncherSettings(isolated.db)

    expect(await readSettings()).toEqual(LAUNCHER_BASE_SETTINGS)
  })

  it('adds the settings, the permissions and the menu entry to a seeded database once', async () => {
    // the isolated database holds only this spec's rows
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await isolated.db.delete(launcherSettingsTable).execute()
    await isolated.db
      .insert(settingsTable)
      .values({ name: 'seeded', value: '1' })
      .execute()
    await isolated.db
      .insert(permissionGroupsTable)
      .values({ name: 'admin' })
      .execute()

    const read = async () => {
      const settings = await readSettings()
      const permissions = await isolated.db
        .select({ name: permissionsTable.routeName })
        .from(permissionsTable)
        .orderBy(asc(permissionsTable.routeName))
        .execute()
      const menu = await isolated.db
        .select()
        .from(menuTable)
        .where(eq(menuTable.id, 44))
        .execute()
      return {
        settings,
        permissions: permissions.map(({ name }) => name),
        menu,
      }
    }

    await runMigrationData()
    const first = await read()
    expect(first.settings).toEqual(LAUNCHER_BASE_SETTINGS)
    expect(first.permissions).toEqual([
      'launcherSettingsEdit',
      'launcherSettingsList',
    ])
    expect(first.menu).toEqual([
      { id: 44, titleKey: 'launcher', isActive: true },
    ])

    await runMigrationData()
    expect(await read()).toEqual(first)
  })
})
