import LauncherSettingsRepository from '../../../src/db/repository/LauncherSettings'
import launcherSettingsTable from '../../../src/db/schema/independent/launcherSettings'

class LauncherSettingsTestRepository extends LauncherSettingsRepository {
  async seedEntry(key: string, value: string, position: number) {
    await this.db
      .insert(launcherSettingsTable)
      .values({ key, value, position })
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(launcherSettingsTable).execute()
  }
}

export default LauncherSettingsTestRepository
