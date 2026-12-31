import type { MySql2Database } from 'drizzle-orm/mysql2'
import { sql } from 'drizzle-orm'
import sponsorClicksTable from '../schema/sponsorClicks'
import isMissingReference from '../isMissingReference'

export interface SponsorClickCount {
  sponsorId: number
  count: number
}

class SponsorClicksRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // One statement, so two clicks at the same moment both count; the row of a sponsor's first click is created here.
  // false when the sponsor was deleted after the route read its link, so there is nothing to count for.
  async count(sponsorId: number): Promise<boolean> {
    try {
      await this.db
        .insert(sponsorClicksTable)
        .values({ sponsorId, count: 1 })
        .onDuplicateKeyUpdate({
          set: { count: sql`${sponsorClicksTable.count} + 1` },
        })
        .execute()
      return true
    } catch (error) {
      if (
        isMissingReference(error, 'sponsorClicks_sponsorId_sponsors_id_fkey')
      ) {
        return false
      }
      throw error
    }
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
