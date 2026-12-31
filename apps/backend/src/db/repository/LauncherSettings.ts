import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc } from 'drizzle-orm'
import type { LauncherSetting } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import LauncherSettingsChangedError from '../../services/launcherSettings/LauncherSettingsChangedError'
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

  // The list is saved as a whole, so a key that is missing from it is removed and the positions follow the order. The
  // rows are locked and compared with the list the page was loaded with: a list another save changed meanwhile is
  // refused with a LauncherSettingsChangedError, as the replacement would undo that change. The lock keeps two saves
  // at once from interleaving their delete and insert.
  async replaceAll(
    settings: readonly LauncherSetting[],
    loaded: readonly LauncherSetting[],
  ): Promise<void> {
    await this.db.transaction(async (transaction) => {
      const stored = await transaction
        .select({
          key: launcherSettingsTable.key,
          value: launcherSettingsTable.value,
        })
        .from(launcherSettingsTable)
        .orderBy(asc(launcherSettingsTable.position))
        .for('update')
        .execute()
      const isLoaded =
        stored.length === loaded.length &&
        stored.every(
          ({ key, value }, index) =>
            key === loaded.at(index)?.key && value === loaded.at(index)?.value,
        )
      if (!isLoaded) {
        throw new LauncherSettingsChangedError()
      }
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
