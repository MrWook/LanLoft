import { eq } from 'drizzle-orm'
import EtiPlayerLinksRepository from '../../../src/db/repository/EtiPlayerLinks'
import etiPlayerLinksTable, {
  EtiPlayerLinkNew,
} from '../../../src/db/schema/independent/etiPlayerLinks'

class EtiPlayerLinksTestRepository extends EtiPlayerLinksRepository {
  async seedEntry(entry: Omit<EtiPlayerLinkNew, 'linkedAt'>) {
    const values = { linkedAt: new Date(), ...entry }
    await this.db.insert(etiPlayerLinksTable).values(values).execute()
    return values
  }

  async findAllOfUser(userId: number) {
    return await this.db
      .select()
      .from(etiPlayerLinksTable)
      .where(eq(etiPlayerLinksTable.userId, userId))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where -- the helper empties the table on purpose
    await this.db.delete(etiPlayerLinksTable).execute()
  }
}

export default EtiPlayerLinksTestRepository
