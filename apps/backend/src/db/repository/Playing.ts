import type { MySql2Database } from 'drizzle-orm/mysql2'
import playingTable, {
  PlayingTable,
  PlayingTableNew,
} from '../schema/independent/playing'
import { gamesTable } from '../schema/independent/games'
import { eq, gte, lt } from 'drizzle-orm'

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

  // the machines that reported since then, the others are switched off or their ETI client was closed
  async findAllWithGameInfo(seenSince: Date): Promise<PlayingWithGameInfo[]> {
    return await this.db
      .select({
        hash: playingTable.hash,
        ip: playingTable.ip,
        player: playingTable.player,
        etiGameId: playingTable.etiGameId,
        lastSeenAt: playingTable.lastSeenAt,
        gameName: gamesTable.name,
        gamedigId: gamesTable.gamedigId,
      })
      .from(playingTable)
      .innerJoin(gamesTable, eq(playingTable.etiGameId, gamesTable.etiId))
      .where(gte(playingTable.lastSeenAt, seenSince))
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

  // the number of machines that last reported before then
  async removeStale(seenBefore: Date): Promise<number> {
    const result = await this.db
      .delete(playingTable)
      .where(lt(playingTable.lastSeenAt, seenBefore))
      .execute()
    return result[0].affectedRows
  }
}

export default PlayingRepository
