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

  async findValue(name: string): Promise<string | null> {
    const result = await this.db
      .select({ value: settingsTable.value })
      .from(settingsTable)
      .where(eq(settingsTable.name, name))
      .execute()
    return result.length ? result[0].value : null
  }

  // Holds the row until the transaction ends, so a second transaction that locks it waits for the first
  async lock(name: string): Promise<void> {
    await this.db
      .select({ name: settingsTable.name })
      .from(settingsTable)
      .where(eq(settingsTable.name, name))
      .for('update')
      .execute()
  }

  async update(name: string, value: string) {
    await this.db
      .update(settingsTable)
      .set({ value })
      .where(eq(settingsTable.name, name))
  }
}

export default SettingsRepository
