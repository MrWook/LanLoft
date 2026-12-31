import SettingsRepository from '../../../src/db/repository/Settings'
import settingsTable, {
  SettingsTable,
} from '../../../src/db/schema/independent/settings'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class SettingsTestRepository extends SettingsRepository {
  async seedEntry(overwriteEntry?: SettingsTable) {
    const values = {
      name: randomUUID(),
      value: randomUUID(),
      ...overwriteEntry,
    }
    const result = await this.db.insert(settingsTable).values(values).execute()

    return { ...values, id: result[0].insertId }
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
