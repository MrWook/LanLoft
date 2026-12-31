import type { MySql2Database } from 'drizzle-orm/mysql2'
import { desc, eq } from 'drizzle-orm'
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
