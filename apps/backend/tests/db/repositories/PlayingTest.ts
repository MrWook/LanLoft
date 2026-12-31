import PlayingRepository from '../../../src/db/repository/Playing'
import playingTable, {
  PlayingTable,
} from '../../../src/db/schema/independent/playing'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class PlayingTestRepository extends PlayingRepository {
  async seedEntry(overwriteEntry?: Partial<PlayingTable>) {
    const values = {
      hash: randomUUID(),
      ip: '127.0.0.1',
      player: randomUUID(),
      etiGameId: 'aoe',
      ...overwriteEntry,
    }
    const result = await this.db.insert(playingTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(hash: string) {
    await this.db
      .delete(playingTable)
      .where(eq(playingTable.hash, hash))
      .execute()
  }
}

export default PlayingTestRepository
