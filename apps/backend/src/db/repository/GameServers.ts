import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import gameServersTable, { GameServersTableNew } from '../schema/gameServers'
import gameServersInfoTable, {
  GameServersInfoTable,
} from '../schema/gameServersInfo'
import { gamesTable } from '../schema/independent/games'

class GameServersRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }
  async findById(id: number) {
    const result = await this.db
      .select()
      .from(gameServersTable)
      .where(eq(gameServersTable.id, id))
      .execute()
    return result.length ? result[0] : null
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

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(gameServersTable)
      .where(eq(gameServersTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // Upsert, a freshly created server has no info row yet
  async updateGameServerInfos(
    id: number,
    gameServerInfos: GameServersInfoTable,
  ) {
    const values = { ...gameServerInfos, serverId: id }
    await this.db
      .insert(gameServersInfoTable)
      .values(values)
      .onDuplicateKeyUpdate({ set: values })
      .execute()
  }

  async create(gameServer: GameServersTableNew) {
    const result = await this.db
      .insert(gameServersTable)
      .values(gameServer)
      .$returningId()

    return result[0]
  }

  async update(id: number, gameServer: GameServersTableNew): Promise<boolean> {
    const result = await this.db
      .update(gameServersTable)
      .set(gameServer)
      .where(eq(gameServersTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default GameServersRepository
