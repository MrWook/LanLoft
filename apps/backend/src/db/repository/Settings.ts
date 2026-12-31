import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import settingsTable, { SettingsTable } from '../schema/independent/settings'

class SettingsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<SettingsTable[]> {
    const result = await this.db.select().from(settingsTable).execute()
    return result
  }

  async update(name: string, value: string) {
    await this.db
      .update(settingsTable)
      .set({ value })
      .where(eq(settingsTable.name, name))
  }
}

export default SettingsRepository
