import type { MySql2Database } from 'drizzle-orm/mysql2'
import { desc, eq, sql } from 'drizzle-orm'
import partiesTable, { type PartiesTable } from '../schema/independent/parties'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

class PartiesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Without the recap, which is the bulk of a row; newest first
  async findAll(): Promise<
    Pick<PartiesTable, 'id' | 'name' | 'start' | 'end'>[]
  > {
    return await this.db
      .select({
        id: partiesTable.id,
        name: partiesTable.name,
        start: partiesTable.start,
        end: partiesTable.end,
      })
      .from(partiesTable)
      .orderBy(desc(partiesTable.start), desc(partiesTable.id))
      .execute()
  }

  async findById(id: number): Promise<PartiesTable | null> {
    const [party] = await this.db
      .select()
      .from(partiesTable)
      .where(eq(partiesTable.id, id))
      .execute()
    return party ?? null
  }

  // null while nothing was archived
  async findLatestCreatedAt(): Promise<Date | null> {
    const [party] = await this.db
      .select({ createdAt: partiesTable.createdAt })
      .from(partiesTable)
      .orderBy(desc(partiesTable.createdAt), desc(partiesTable.id))
      .limit(1)
      .execute()
    return party?.createdAt ?? null
  }

  // Locks the newest row until the transaction ends. The database's clock wrote createdAt, so it measures the minute too
  async lockArchivedWithinAMinute(): Promise<boolean> {
    const [party] = await this.db
      .select({
        isRecent: sql<number>`${partiesTable.createdAt} > NOW() - INTERVAL 60 SECOND`,
      })
      .from(partiesTable)
      .orderBy(desc(partiesTable.createdAt), desc(partiesTable.id))
      .limit(1)
      .for('update')
      .execute()
    return Boolean(party?.isRecent)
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
