import { eq } from 'drizzle-orm'
import SponsorsRepository from '../../../src/db/repository/Sponsors'
import sponsorsTable, {
  SponsorsTable,
} from '../../../src/db/schema/independent/sponsors'

class SponsorsTestRepository extends SponsorsRepository {
  async seedEntry(overwriteEntry?: Partial<SponsorsTable>) {
    const values = {
      name: 'Sponsor',
      logoId: null,
      link: null,
      position: 1,
      ...overwriteEntry,
    }
    const result = await this.db.insert(sponsorsTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async findPositions(): Promise<Record<number, number>> {
    const rows = await this.db.select().from(sponsorsTable).execute()
    return Object.fromEntries(rows.map(({ id, position }) => [id, position]))
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(sponsorsTable)
      .where(eq(sponsorsTable.id, id))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(sponsorsTable).execute()
  }
}

export default SponsorsTestRepository
