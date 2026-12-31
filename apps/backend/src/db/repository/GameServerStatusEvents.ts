import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, gte, lt } from 'drizzle-orm'
import gameServerStatusEventsTable from '../schema/gameServerStatusEvents'

export interface GameServerStatusEvent {
  online: boolean
  at: Date
}

class GameServerStatusEventsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findLast(gameServerId: number): Promise<GameServerStatusEvent | null> {
    const [row] = await this.db
      .select({
        online: gameServerStatusEventsTable.online,
        at: gameServerStatusEventsTable.at,
      })
      .from(gameServerStatusEventsTable)
      .where(eq(gameServerStatusEventsTable.gameServerId, gameServerId))
      .orderBy(
        desc(gameServerStatusEventsTable.at),
        desc(gameServerStatusEventsTable.id),
      )
      .limit(1)
      .execute()
    return row ?? null
  }

  // The last event before a moment, which is the state a window starting there begins with
  async findLastBefore(
    gameServerId: number,
    before: Date,
  ): Promise<GameServerStatusEvent | null> {
    const [row] = await this.db
      .select({
        online: gameServerStatusEventsTable.online,
        at: gameServerStatusEventsTable.at,
      })
      .from(gameServerStatusEventsTable)
      .where(
        and(
          eq(gameServerStatusEventsTable.gameServerId, gameServerId),
          lt(gameServerStatusEventsTable.at, before),
        ),
      )
      .orderBy(
        desc(gameServerStatusEventsTable.at),
        desc(gameServerStatusEventsTable.id),
      )
      .limit(1)
      .execute()
    return row ?? null
  }

  async insert(gameServerId: number, online: boolean, at: Date) {
    await this.db
      .insert(gameServerStatusEventsTable)
      .values({ gameServerId, online, at })
      .execute()
  }

  async findSince(
    gameServerId: number,
    since: Date,
  ): Promise<GameServerStatusEvent[]> {
    return await this.db
      .select({
        online: gameServerStatusEventsTable.online,
        at: gameServerStatusEventsTable.at,
      })
      .from(gameServerStatusEventsTable)
      .where(
        and(
          eq(gameServerStatusEventsTable.gameServerId, gameServerId),
          gte(gameServerStatusEventsTable.at, since),
        ),
      )
      .orderBy(
        asc(gameServerStatusEventsTable.at),
        asc(gameServerStatusEventsTable.id),
      )
      .execute()
  }
}

export default GameServerStatusEventsRepository
