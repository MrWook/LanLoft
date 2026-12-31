import type { MySql2Database } from 'drizzle-orm/mysql2'
import settingsTable, { SettingsTable } from '../schema/independent/settings'

class SettingsRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<SettingsTable[]> {
    const result = await this.db.select().from(settingsTable).execute()
    return result
  }
}

export default SettingsRepository
