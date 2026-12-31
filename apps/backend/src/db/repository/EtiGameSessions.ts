import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { ResultSetHeader } from 'mysql2'
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import etiGameSessionsTable, {
  EtiGameSession,
  EtiGameSessionNew,
} from '../schema/independent/etiGameSessions'
import etiPlayersTable from '../schema/independent/etiPlayers'
import etiPlayerLinksTable from '../schema/independent/etiPlayerLinks'
import usersTable from '../schema/users'
import { gamesTable } from '../schema/independent/games'

export interface OpenSessionSummary {
  playerId: number
  player: string
  etiGameId: string
}

export interface OpenSessionWithGameInfo extends OpenSessionSummary {
  // the linked user, null for a player without a link or one linked to a user who is not active
  userId: number | null
  // whether the player has a link at all, even to a user who is not active, so staff can still clear it
  isLinked: boolean
  gameName: string
  gamedigId: string | null
  // the start of the open session, so a player whose PC crashed hours ago doesn't look current
  startedAt: Date
}

// An update assigns left to right, so durationSeconds reads the endedAt set just before it. Passing the date again
// would be serialized in the connection's time zone, unlike the column's own value.
const durationUntilEnd = sql`TIMESTAMPDIFF(SECOND, ${etiGameSessionsTable.startedAt}, ${etiGameSessionsTable.endedAt})`

// A player linked to an active user shows under the name the attendee list gives that user. A link to a user who is
// not active counts as none, since such a user shows nowhere else either.
const isLinkedUserActive = sql`${usersTable.status} = ${UserStatus.ACTIVE}`
const playerName = sql<string>`CASE WHEN ${isLinkedUserActive} THEN COALESCE(${usersTable.nickname}, ${usersTable.username}, ${etiPlayersTable.name}) ELSE ${etiPlayersTable.name} END`
const linkedUserId = sql<
  number | null
>`CASE WHEN ${isLinkedUserActive} THEN ${etiPlayerLinksTable.userId} ELSE NULL END`
// MariaDB answers a comparison with 0 or 1, so the value is turned into a boolean.
const hasLink = sql<boolean>`${etiPlayerLinksTable.userId} IS NOT NULL`.mapWith(
  Boolean,
)
const linkJoin = and(
  eq(etiPlayerLinksTable.source, etiPlayersTable.source),
  eq(etiPlayerLinksTable.sourceKey, etiPlayersTable.sourceKey),
)
const linkedUserJoin = eq(usersTable.id, etiPlayerLinksTable.userId)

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
        player: playerName,
        userId: linkedUserId,
        isLinked: hasLink,
        etiGameId: etiGameSessionsTable.etiGameId,
        gameName: gamesTable.name,
        gamedigId: gamesTable.gamedigId,
        startedAt: etiGameSessionsTable.startedAt,
      })
      .from(etiGameSessionsTable)
      .innerJoin(
        etiPlayersTable,
        eq(etiGameSessionsTable.playerId, etiPlayersTable.id),
      )
      .leftJoin(etiPlayerLinksTable, linkJoin)
      .leftJoin(usersTable, linkedUserJoin)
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
        player: playerName,
        etiGameId: etiGameSessionsTable.etiGameId,
      })
      .from(etiGameSessionsTable)
      .innerJoin(
        etiPlayersTable,
        eq(etiGameSessionsTable.playerId, etiPlayersTable.id),
      )
      .leftJoin(etiPlayerLinksTable, linkJoin)
      .leftJoin(usersTable, linkedUserJoin)
      .where(isNull(etiGameSessionsTable.endedAt))
      .execute()
  }
  // The active users linked to a player in an open session, of any game and source, for the chat presence
  async findPlayingUserIds(): Promise<number[]> {
    const rows = await this.db
      .selectDistinct({ userId: usersTable.id })
      .from(etiGameSessionsTable)
      .innerJoin(
        etiPlayersTable,
        eq(etiGameSessionsTable.playerId, etiPlayersTable.id),
      )
      .innerJoin(etiPlayerLinksTable, linkJoin)
      .innerJoin(usersTable, linkedUserJoin)
      .where(and(isNull(etiGameSessionsTable.endedAt), isLinkedUserActive))
      .execute()
    return rows.map((row) => row.userId)
  }

  // 0 when no lan-server session is stored, so the sync reads the source from its first id.
  async findMaxLanServerSessionId(): Promise<number> {
    const results = await this.db
      .select({
        maxId: sql<
          number | null
        >`MAX(${etiGameSessionsTable.lanServerSessionId})`.mapWith(Number),
      })
      .from(etiGameSessionsTable)
      .execute()
    const result = results.at(0)
    return result?.maxId ?? 0
  }

  async findOpenLanServerSessionIds(): Promise<number[]> {
    const rows = await this.db
      .select({ id: etiGameSessionsTable.lanServerSessionId })
      .from(etiGameSessionsTable)
      .where(
        and(
          isNull(etiGameSessionsTable.endedAt),
          isNotNull(etiGameSessionsTable.lanServerSessionId),
        ),
      )
      .execute()
    return rows.map((row) => Number(row.id))
  }

  // A known session only takes over an end it lacks: the COALESCE never sets endedAt back to null, so a session an
  // admin or the one-open-session rule ended stays ended while the lan-server still has it open. The start, the game
  // and the player stay as first copied.
  async upsertLanServerSessions(
    sessions: (EtiGameSessionNew & { lanServerSessionId: number })[],
  ): Promise<void> {
    if (sessions.length === 0) {
      return
    }
    await this.db
      .insert(etiGameSessionsTable)
      .values(sessions)
      .onDuplicateKeyUpdate({
        set: {
          endedAt: sql`COALESCE(${etiGameSessionsTable.endedAt}, VALUES(${etiGameSessionsTable.endedAt}))`,
          durationSeconds: sql`COALESCE(${etiGameSessionsTable.durationSeconds}, VALUES(${etiGameSessionsTable.durationSeconds}))`,
        },
      })
      .execute()
  }

  // A player has at most one open session: the lan-server can leave an old one open when it misses the end. Every open
  // session with a later open one of the same player ends at the start of the player's next session, whether that one
  // is open or not. The ids and the start of the next session are read in a derived table, which the database builds
  // before the update, as an update may not read the table it writes in a plain subquery.
  async endSupersededOpenSessions(): Promise<number> {
    const [result] = await this.db.execute(sql`
      UPDATE \`etiGameSessions\` AS stale
      INNER JOIN (
        SELECT superseded.\`id\`, MIN(later.\`startedAt\`) AS nextStartedAt
        FROM \`etiGameSessions\` AS superseded
        INNER JOIN \`etiGameSessions\` AS later
          ON later.\`playerId\` = superseded.\`playerId\`
          AND (later.\`startedAt\` > superseded.\`startedAt\`
            OR (later.\`startedAt\` = superseded.\`startedAt\` AND later.\`id\` > superseded.\`id\`))
        WHERE superseded.\`endedAt\` IS NULL
          AND EXISTS (
            SELECT 1 FROM \`etiGameSessions\` AS newer
            WHERE newer.\`playerId\` = superseded.\`playerId\`
              AND newer.\`endedAt\` IS NULL
              AND (newer.\`startedAt\` > superseded.\`startedAt\`
                OR (newer.\`startedAt\` = superseded.\`startedAt\` AND newer.\`id\` > superseded.\`id\`))
          )
        GROUP BY superseded.\`id\`
      ) AS successor ON successor.\`id\` = stale.\`id\`
      SET stale.\`endedAt\` = successor.nextStartedAt,
        stale.\`durationSeconds\` = TIMESTAMPDIFF(SECOND, stale.\`startedAt\`, successor.nextStartedAt)
      WHERE stale.\`endedAt\` IS NULL
    `)
    // an UPDATE answers with a result header, which the type of execute does not know
    return (result as ResultSetHeader).affectedRows
  }
}

export default EtiGameSessionsRepository
