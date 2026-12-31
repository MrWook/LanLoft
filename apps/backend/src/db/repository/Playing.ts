import type { MySql2Database } from 'drizzle-orm/mysql2'
import playingTable, {
  PlayingTable,
  PlayingTableNew,
} from '../schema/independent/playing'
import { gamesTable } from '../schema/independent/games'
import { count, eq } from 'drizzle-orm'

export type PlayingWithGameInfo = PlayingTable & {
  gameName: string
  gamedigId: string | null
}

class PlayingRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<PlayingTable[]> {
    const result = await this.db.select().from(playingTable).execute()
    return result
  }

  async count(): Promise<number> {
    const [result] = await this.db
      .select({ machines: count() })
      .from(playingTable)
      .execute()
    return result.machines
  }

  async findByHash(hash: string): Promise<PlayingTable[]> {
    const result = await this.db
      .select()
      .from(playingTable)
      .where(eq(playingTable.hash, hash))
      .execute()
    return result
  }

  async add(data: PlayingTableNew) {
    const result = await this.db
      .insert(playingTable)
      .values(data)
      .onDuplicateKeyUpdate({
        set: data,
      })
      .$returningId()
    return {
      ...result[0],
      ...data,
    }
  }

  async findAllWithGameInfo(): Promise<PlayingWithGameInfo[]> {
    return await this.db
      .select({
        hash: playingTable.hash,
        ip: playingTable.ip,
        player: playingTable.player,
        etiGameId: playingTable.etiGameId,
        gameName: gamesTable.name,
        gamedigId: gamesTable.gamedigId,
      })
      .from(playingTable)
      .innerJoin(gamesTable, eq(playingTable.etiGameId, gamesTable.etiId))
      .execute()
  }

  async remove(etiGameId: string): Promise<boolean> {
    const result = await this.db
      .delete(playingTable)
      .where(eq(playingTable.etiGameId, etiGameId))
      .execute()
    return result[0].affectedRows > 0
  }

  async removeByHash(hash: string): Promise<boolean> {
    const result = await this.db
      .delete(playingTable)
      .where(eq(playingTable.hash, hash))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default PlayingRepository
