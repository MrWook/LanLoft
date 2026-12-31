import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, isNull, sql } from 'drizzle-orm'
import etiGameSessionsTable, {
  EtiGameSession,
} from '../schema/independent/etiGameSessions'
import etiPlayersTable from '../schema/independent/etiPlayers'
import { gamesTable } from '../schema/independent/games'

export interface OpenSessionSummary {
  playerId: number
  player: string
  etiGameId: string
}

export interface OpenSessionWithGameInfo extends OpenSessionSummary {
  gameName: string
  gamedigId: string | null
}

// An update assigns left to right, so durationSeconds reads the endedAt set just before it. Passing the date again
// would be serialized in the connection's time zone, unlike the column's own value.
const durationUntilEnd = sql`TIMESTAMPDIFF(SECOND, ${etiGameSessionsTable.startedAt}, ${etiGameSessionsTable.endedAt})`

class EtiGameSessionsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findOpenByPlayer(
    playerId: number,
  ): Promise<EtiGameSession | undefined> {
    const [session] = await this.db
      .select()
      .from(etiGameSessionsTable)
      .where(
        and(
          eq(etiGameSessionsTable.playerId, playerId),
          isNull(etiGameSessionsTable.endedAt),
        ),
      )
      .execute()
    return session
  }

  async open(
    playerId: number,
    etiGameId: string,
    startedAt: Date,
  ): Promise<number> {
    const result = await this.db
      .insert(etiGameSessionsTable)
      .values({ playerId, etiGameId, startedAt })
      .execute()
    return result[0].insertId
  }

  async endOpenByPlayer(playerId: number, endedAt: Date): Promise<boolean> {
    const result = await this.db
      .update(etiGameSessionsTable)
      .set({
        endedAt,
        durationSeconds: durationUntilEnd,
      })
      .where(
        and(
          eq(etiGameSessionsTable.playerId, playerId),
          isNull(etiGameSessionsTable.endedAt),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  async endOpenByGame(etiGameId: string, endedAt: Date): Promise<boolean> {
    const result = await this.db
      .update(etiGameSessionsTable)
      .set({
        endedAt,
        durationSeconds: durationUntilEnd,
      })
      .where(
        and(
          eq(etiGameSessionsTable.etiGameId, etiGameId),
          isNull(etiGameSessionsTable.endedAt),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // The join on the game's etiId is case-insensitive through the column collation, so the lan-server's CSGO finds csgo.
  async findOpenWithGameInfo(): Promise<OpenSessionWithGameInfo[]> {
    return await this.db
      .select({
        playerId: etiGameSessionsTable.playerId,
        player: etiPlayersTable.name,
        etiGameId: etiGameSessionsTable.etiGameId,
        gameName: gamesTable.name,
        gamedigId: gamesTable.gamedigId,
      })
      .from(etiGameSessionsTable)
      .innerJoin(
        etiPlayersTable,
        eq(etiGameSessionsTable.playerId, etiPlayersTable.id),
      )
      .innerJoin(
        gamesTable,
        eq(etiGameSessionsTable.etiGameId, gamesTable.etiId),
      )
      .where(isNull(etiGameSessionsTable.endedAt))
      .execute()
  }

  // Without the games join, so the change detection also sees a session of a game LanLoft does not know.
  async findOpenSummary(): Promise<OpenSessionSummary[]> {
    return await this.db
      .select({
        playerId: etiGameSessionsTable.playerId,
        player: etiPlayersTable.name,
        etiGameId: etiGameSessionsTable.etiGameId,
      })
      .from(etiGameSessionsTable)
      .innerJoin(
        etiPlayersTable,
        eq(etiGameSessionsTable.playerId, etiPlayersTable.id),
      )
      .where(isNull(etiGameSessionsTable.endedAt))
      .execute()
  }
}

export default EtiGameSessionsRepository
