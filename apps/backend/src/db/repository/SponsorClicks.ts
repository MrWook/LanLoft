import type { MySql2Database } from 'drizzle-orm/mysql2'
import { sql } from 'drizzle-orm'
import sponsorClicksTable from '../schema/sponsorClicks'

export interface SponsorClickCount {
  sponsorId: number
  count: number
}

class SponsorClicksRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // One statement, so two clicks at the same moment both count; the row of a sponsor's first click is created here
  async count(sponsorId: number): Promise<void> {
    await this.db
      .insert(sponsorClicksTable)
      .values({ sponsorId, count: 1 })
      .onDuplicateKeyUpdate({
        set: { count: sql`${sponsorClicksTable.count} + 1` },
      })
      .execute()
  }

  // only the sponsors that got a click
  async list(): Promise<SponsorClickCount[]> {
    return await this.db
      .select({
        sponsorId: sponsorClicksTable.sponsorId,
        count: sponsorClicksTable.count,
      })
      .from(sponsorClicksTable)
      .execute()
  }

  async clear(): Promise<void> {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(sponsorClicksTable).execute()
  }
}

export default SponsorClicksRepository
