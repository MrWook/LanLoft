import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import gameServersInfoTable, {
  GameServersInfoTable,
} from '../schema/gameServersInfo'

class GameServersInfoRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<GameServersInfoTable[]> {
    const result = await this.db.select().from(gameServersInfoTable).execute()
    return result
  }

  async delete(id: number) {
    await this.db
      .delete(gameServersInfoTable)
      .where(eq(gameServersInfoTable.serverId, id))
      .execute()
  }
}

export default GameServersInfoRepository
