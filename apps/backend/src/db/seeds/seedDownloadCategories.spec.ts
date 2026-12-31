import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asc, eq, sql } from 'drizzle-orm'
import seedDownloadCategories from './seedDownloadCategories'
import downloadCategoriesTable from '../schema/independent/downloadCategories'
import settingsTable from '../schema/independent/settings'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

const MIGRATION = path.join(
  __dirname,
  '../migrations/20261226113833_download_categories/migration.sql',
)

// The data statements of the migration: everything after the generated schema changes
const migrationData = () =>
  readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .filter((statement) => statement.includes('INSERT INTO'))
    .map((statement) => statement.trim())

// A database of its own: the spec empties and fills the whole table and the settings
describe('seedDownloadCategories', () => {
  let isolated: IsolatedDatabase

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await isolated.stop()
  })

  beforeEach(async () => {
    // the spec starts from empty tables, a seed or migration run before it left rows behind
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await isolated.db.delete(downloadCategoriesTable)
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await isolated.db.delete(settingsTable)
  })

  const names = async () =>
    (
      await isolated.db
        .select()
        .from(downloadCategoriesTable)
        .orderBy(asc(downloadCategoriesTable.position))
    ).map(({ name }) => name)

  const runMigrationData = async () => {
    for (const statement of migrationData()) {
      await isolated.db.execute(sql.raw(statement))
    }
  }

  const setLanguage = async (value: string) => {
    await isolated.db.insert(settingsTable).values({ name: 'language', value })
  }

  it('seeds five categories in German for a German party', async () => {
    await setLanguage('de')

    await seedDownloadCategories(isolated.db)

    expect(await names()).toEqual([
      'Spiel',
      'Patch',
      'Tool',
      'Karte',
      'Sonstiges',
    ])
  })

  it('seeds five categories in English for any other language', async () => {
    await setLanguage('en')

    await seedDownloadCategories(isolated.db)

    expect(await names()).toEqual(['Game', 'Patch', 'Tool', 'Map', 'Other'])
  })

  describe('the migration', () => {
    it('adds the categories in the language of a database that has run before', async () => {
      await setLanguage('de')

      await runMigrationData()

      expect(await names()).toEqual([
        'Spiel',
        'Patch',
        'Tool',
        'Karte',
        'Sonstiges',
      ])
    })

    it('adds the English names for another language', async () => {
      await setLanguage('en')

      await runMigrationData()

      expect(await names()).toEqual(['Game', 'Patch', 'Tool', 'Map', 'Other'])
    })

    it('adds nothing to a fresh database, whose seed does it', async () => {
      await runMigrationData()

      expect(await names()).toEqual([])
    })

    it('leaves a table the staff filled alone', async () => {
      await setLanguage('de')
      await isolated.db
        .insert(downloadCategoriesTable)
        .values({ name: 'Mine', position: 0 })

      await runMigrationData()

      expect(await names()).toEqual(['Mine'])
    })
  })

  it('keeps the settings untouched', async () => {
    await setLanguage('de')
    await seedDownloadCategories(isolated.db)

    const rows = await isolated.db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.name, 'language'))
    expect(rows).toHaveLength(1)
  })
})
