import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import gameServersTable, {
  GameServersTable,
  GameServersTableNew,
} from '../schema/gameServers'

export type GameServerInfo = Pick<
  GameServersTable,
  'serverName' | 'map' | 'maxPlayers' | 'players' | 'bots'
>

class GameServersRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<GameServersTable[]> {
    const result = await this.db.select().from(gameServersTable).execute()
    return result
  }

  async remove(id: number) {
    await this.db
      .delete(gameServersTable)
      .where(eq(gameServersTable.id, id))
      .execute()
  }

  async updateGameServerInfos(id: number, gameServerInfos: GameServerInfo) {
    await this.db
      .update(gameServersTable)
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
