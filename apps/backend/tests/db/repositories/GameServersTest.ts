import GameServersRepository from '../../../src/db/repository/GameServers'
import gameServersTable, {
  GameServersTable,
} from '../../../src/db/schema/gameServers'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class GameServersTestRepository extends GameServersRepository {
  async seedEntry(overwriteEntry?: Partial<GameServersTable>) {
    const values = {
      gamedigId: randomUUID(),
      ip: '127.0.0.1',
      port: '12354',
      customServer: false,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(gameServersTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(gameServersTable)
      .where(eq(gameServersTable.id, id))
      .execute()
  }
}

export default GameServersTestRepository
