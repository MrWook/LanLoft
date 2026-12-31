import type { MySql2Database } from 'drizzle-orm/mysql2'
import playingTable, {
  PlayingTable,
  PlayingTableNew,
} from '@repo/shared/src/db/schema/independent/playing'
import { gamesTable } from '@repo/shared/src/db/schema/independent/games'
import { eq } from 'drizzle-orm'

class PlayingRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<PlayingTable[]> {
    const result = await this.db.select().from(playingTable).execute()
    return result
  }

  async add(data: PlayingTableNew) {
    const result = await this.db
      .insert(playingTable)
      .values(data)
      .$returningId()
    return {
      ...result[0],
      ...data,
    }
  }

  async findAllWithGameInfo(): Promise<
    (PlayingTable & { gameName: string; gamedigId: string })[]
  > {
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

  async remove(etiGameId: string) {
    await this.db
      .delete(playingTable)
      .where(eq(playingTable.etiGameId, etiGameId))
      .execute()
  }
}

export default PlayingRepository

export type PlayingWithGameInfo = PlayingTable & {
  gameName: string
  gamedigId: string
}
