import EtiPlayersRepository from '../../../src/db/repository/EtiPlayers'
import etiPlayersTable, {
  EtiPlayer,
  EtiPlayerSource,
} from '../../../src/db/schema/independent/etiPlayers'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class EtiPlayersTestRepository extends EtiPlayersRepository {
  async seedEntry(overwriteEntry?: Partial<EtiPlayer>) {
    const now = new Date()
    const values = {
      source: EtiPlayerSource.ETI,
      sourceKey: randomUUID(),
      name: randomUUID(),
      ip: '127.0.0.1',
      firstSeenAt: now,
      lastSeenAt: now,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(etiPlayersTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(etiPlayersTable)
      .where(eq(etiPlayersTable.id, id))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where -- the helper empties the table on purpose
    await this.db.delete(etiPlayersTable).execute()
  }
}

export default EtiPlayersTestRepository
