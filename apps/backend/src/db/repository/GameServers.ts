import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import gameServersTable, {
  GameServersTableNew,
} from '@repo/shared/src/db/schema/gameServers'
import gameServersInfoTable, {
  GameServersInfoTable,
} from '@repo/shared/src/db/schema/gameServersInfo'
import { gamesTable } from '@repo/shared/src/db/schema/independent/games'

class GameServersRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAllWithInfo() {
    const result = await this.db
      .select()
      .from(gameServersTable)
      .leftJoin(
        gameServersInfoTable,
        eq(gameServersTable.id, gameServersInfoTable.serverId),
      )
      .innerJoin(
        gamesTable,
        eq(gameServersTable.gamedigId, gamesTable.gamedigId),
      )
      .execute()
    return result
  }

  async remove(id: number) {
    await this.db
      .delete(gameServersTable)
      .where(eq(gameServersTable.id, id))
      .execute()
  }

  async updateGameServerInfos(
    id: number,
    gameServerInfos: GameServersInfoTable,
  ) {
    await this.db
      .update(gameServersInfoTable)
      .set(gameServerInfos)
      .where(eq(gameServersTable.id, id))
      .execute()
  }

  async create(gameServer: GameServersTableNew) {
    const result = await this.db
      .insert(gameServersTable)
      .values(gameServer)
      .$returningId()

    return result[0]
  }

  async update(id: number, gameServer: GameServersTableNew) {
    await this.db
      .update(gameServersTable)
      .set(gameServer)
      .where(eq(gameServersTable.id, id))
  }
}

export default GameServersRepository
