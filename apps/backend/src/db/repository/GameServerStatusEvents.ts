import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, gte, lt } from 'drizzle-orm'
import gameServerStatusEventsTable from '../schema/gameServerStatusEvents'

export interface GameServerStatusEvent {
  online: boolean
  at: Date
}

export interface LastGameServerStatusEvent extends GameServerStatusEvent {
  id: number
  notifyPending: boolean
}

class GameServerStatusEventsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findLast(
    gameServerId: number,
  ): Promise<LastGameServerStatusEvent | null> {
    const rows = await this.db
      .select({
        id: gameServerStatusEventsTable.id,
        online: gameServerStatusEventsTable.online,
        at: gameServerStatusEventsTable.at,
        notifyPending: gameServerStatusEventsTable.notifyPending,
      })
      .from(gameServerStatusEventsTable)
      .where(eq(gameServerStatusEventsTable.gameServerId, gameServerId))
      .orderBy(
        desc(gameServerStatusEventsTable.at),
        desc(gameServerStatusEventsTable.id),
      )
      .limit(1)
      .execute()
    const row = rows.at(0)
    return row ?? null
  }

  // The last event before a moment, which is the state a window starting there begins with
  async findLastBefore(
    gameServerId: number,
    before: Date,
  ): Promise<GameServerStatusEvent | null> {
    const rows = await this.db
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
    const row = rows.at(0)
    return row ?? null
  }

  async insert(
    gameServerId: number,
    online: boolean,
    at: Date,
    notifyPending = false,
  ) {
    await this.db
      .insert(gameServerStatusEventsTable)
      .values({ gameServerId, online, at, notifyPending })
      .execute()
  }

  // Clears the owed push of an event and tells whether this call cleared it. Two polls that overlap, or two processes,
  // read the flag both set, and only the one whose update matched the row sends the push.
  async claimNotification(id: number): Promise<boolean> {
    const [result] = await this.db
      .update(gameServerStatusEventsTable)
      .set({ notifyPending: false })
      .where(
        and(
          eq(gameServerStatusEventsTable.id, id),
          eq(gameServerStatusEventsTable.notifyPending, true),
        ),
      )
      .execute()
    return result.affectedRows > 0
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
