import { MySql2Database } from 'drizzle-orm/mysql2'
import { LAUNCHER_BASE_SETTINGS } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import launcherSettingsTable from '../schema/independent/launcherSettings'

export default async function seedLauncherSettings(
  db: MySql2Database,
): Promise<void> {
  await db.insert(launcherSettingsTable).values(
    LAUNCHER_BASE_SETTINGS.map(({ key, value }, position) => ({
      key,
      value,
      position,
    })),
  )
}
