import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc } from 'drizzle-orm'
import type { LauncherSetting } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import launcherSettingsTable from '../schema/independent/launcherSettings'

class LauncherSettingsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<LauncherSetting[]> {
    return await this.db
      .select({
        key: launcherSettingsTable.key,
        value: launcherSettingsTable.value,
      })
      .from(launcherSettingsTable)
      .orderBy(asc(launcherSettingsTable.position))
      .execute()
  }

  // The list is saved as a whole, so a key that is missing from it is removed and the positions follow the order.
  async replaceAll(settings: readonly LauncherSetting[]): Promise<void> {
    await this.db.transaction(async (transaction) => {
      await transaction.delete(launcherSettingsTable).execute()
      if (settings.length === 0) {
        return
      }
      await transaction
        .insert(launcherSettingsTable)
        .values(
          settings.map(({ key, value }, position) => ({
            key,
            value,
            position,
          })),
        )
        .execute()
    })
  }
}

export default LauncherSettingsRepository
