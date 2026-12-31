import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, ne } from 'drizzle-orm'
import settingsTable, { SettingsTable } from '../schema/independent/settings'

// the zone of a fresh install, and the one the code falls back to while the setting is missing
export const DEFAULT_TIME_ZONE = 'Europe/Berlin'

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

  // Locks the row like lock and reads its value with the same statement. A locking read sees the newest committed
  // value, while a plain read in a repeatable-read transaction (the archive of a party) sees its snapshot, which may be
  // older than the row it just locked.
  async lockValue(name: string): Promise<string | null> {
    const result = await this.db
      .select({ value: settingsTable.value })
      .from(settingsTable)
      .where(eq(settingsTable.name, name))
      .for('update')
      .execute()
    return result.at(0)?.value ?? null
  }

  // Sets the value only when it differs and resolves whether this call changed the row, so of several callers racing
  // for the same change only one gets true
  async change(name: string, value: string): Promise<boolean> {
    const [result] = await this.db
      .update(settingsTable)
      .set({ value })
      .where(and(eq(settingsTable.name, name), ne(settingsTable.value, value)))
    return result.affectedRows > 0
  }

  async update(name: string, value: string) {
    await this.db
      .update(settingsTable)
      .set({ value })
      .where(eq(settingsTable.name, name))
  }
}

export default SettingsRepository
