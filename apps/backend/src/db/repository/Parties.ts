import type { MySql2Database } from 'drizzle-orm/mysql2'
import { desc, eq, sql } from 'drizzle-orm'
import partiesTable, { type PartiesTable } from '../schema/independent/parties'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

class PartiesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // The list leaves out the recap, which is the bulk of a row, and puts the newest party first. It reads only the two
  // numbers the Hall of Fame shows on a party's card out of it, so a card says more than the dates.
  async findAll(): Promise<
    (Pick<PartiesTable, 'id' | 'name' | 'start' | 'end'> & {
      attendees: number
      tournaments: number
    })[]
  > {
    return await this.db
      .select({
        id: partiesTable.id,
        name: partiesTable.name,
        start: partiesTable.start,
        end: partiesTable.end,
        attendees:
          sql<number>`coalesce(cast(json_value(${partiesTable.recap}, '$.attendees.registered') as unsigned), 0)`.mapWith(
            Number,
          ),
        tournaments:
          sql<number>`coalesce(json_length(${partiesTable.recap}, '$.tournaments'), 0)`.mapWith(
            Number,
          ),
      })
      .from(partiesTable)
      .orderBy(desc(partiesTable.start), desc(partiesTable.id))
      .execute()
  }

  async findById(id: number): Promise<PartiesTable | null> {
    const parties = await this.db
      .select()
      .from(partiesTable)
      .where(eq(partiesTable.id, id))
      .execute()
    const party = parties.at(0)
    return party ?? null
  }

  // It locks the newest row until the transaction ends. The database's clock wrote createdAt, so it measures the minute
  // too.
  async lockArchivedWithinAMinute(): Promise<boolean> {
    const parties = await this.db
      .select({
        isRecent: sql<number>`${partiesTable.createdAt} > NOW() - INTERVAL 60 SECOND`,
      })
      .from(partiesTable)
      .orderBy(desc(partiesTable.createdAt), desc(partiesTable.id))
      .limit(1)
      .for('update')
      .execute()
    const party = parties.at(0)
    return Boolean(party?.isRecent)
  }

  // The time of the last archive, from which on the lan-server sync copies sessions and players; null before the first.
  async findLastArchivedAt(): Promise<Date | null> {
    const parties = await this.db
      .select({ createdAt: partiesTable.createdAt })
      .from(partiesTable)
      .orderBy(desc(partiesTable.createdAt), desc(partiesTable.id))
      .limit(1)
      .execute()
    const party = parties.at(0)
    return party?.createdAt ?? null
  }

  // The id of the newest archived party, 0 before the first. It tells the parties apart that an install runs one after
  // the other, whose timetable ids start at 1 each time.
  async findLastId(): Promise<number> {
    const parties = await this.db
      .select({ id: partiesTable.id })
      .from(partiesTable)
      .orderBy(desc(partiesTable.id))
      .limit(1)
      .execute()
    return parties.at(0)?.id ?? 0
  }

  async insert(party: {
    name: string
    start: Date
    end: Date
    recap: PartyRecap
  }): Promise<number> {
    const [{ id }] = await this.db
      .insert(partiesTable)
      .values(party)
      .$returningId()
    return id
  }
}

export default PartiesRepository
