import GameInformationRepository from '../../../src/db/repository/GameInformation'
import gameInformationTable, {
  GameInformationTable,
} from '../../../src/db/schema/independent/gameInformation'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class GameInformationTestRepository extends GameInformationRepository {
  async seedEntry(overwriteEntry?: Partial<GameInformationTable>) {
    const values = {
      name: randomUUID(),
      slug: randomUUID(),
      language: 'de',
      content: 'someContent',
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(gameInformationTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(gameInformationTable)
      .where(eq(gameInformationTable.id, id))
      .execute()
  }
}

export default GameInformationTestRepository
