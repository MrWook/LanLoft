import SettingsRepository from '../../../src/db/repository/Settings'
import settingsTable, {
  SettingsTable,
} from '../../../src/db/schema/independent/settings'
import { eq } from 'drizzle-orm'

class SettingsTestRepository extends SettingsRepository {
  async seedEntry(overwriteEntry?: SettingsTable) {
    await this.db
      .insert(settingsTable)
      .values({
        name: 'someName',
        value: 'someValue',
        ...overwriteEntry,
      })
      .execute()
  }

  async deleteEntry(name: string) {
    await this.db
      .delete(settingsTable)
      .where(eq(settingsTable.name, name))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(settingsTable).execute()
  }
}

export default SettingsTestRepository
