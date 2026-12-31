import GamesRepository from '../../../src/db/repository/Games'
import gamesTable, {
  GamesTableNew,
} from '../../../src/db/schema/independent/games'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class GamesTestRepository extends GamesRepository {
  async seedEntry(overwriteEntry?: Partial<Omit<GamesTableNew, 'id'>>) {
    const values = {
      name: randomUUID(),
      gamedigId: randomUUID(),
      etiId: randomUUID(),
      ...overwriteEntry,
    }
    const result = await this.db.insert(gamesTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(name: string) {
    await this.db.delete(gamesTable).where(eq(gamesTable.name, name)).execute()
  }
}

export default GamesTestRepository
