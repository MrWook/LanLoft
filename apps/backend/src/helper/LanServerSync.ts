import type { FastifyBaseLogger } from 'fastify'
import type EtiPlayersRepository from '../db/repository/EtiPlayers'
import type EtiGameSessionsRepository from '../db/repository/EtiGameSessions'
import type { OpenSessionSummary } from '../db/repository/EtiGameSessions'
import type PartiesRepository from '../db/repository/Parties'
import type { EtiGameSessionNew } from '../db/schema/independent/etiGameSessions'
import {
  ETI_IP_LENGTH,
  ETI_TEXT_LENGTH,
  EtiPlayerSource,
} from '../db/schema/independent/etiPlayers'
import readLanServerDb, {
  type LanServerPlayer,
  type LanServerSession,
} from '../services/lanServer/readLanServerDb'

export const LAN_SERVER_SYNC_INTERVAL_MS = 5_000

interface LanServerSyncDeps {
  players: EtiPlayersRepository
  sessions: EtiGameSessionsRepository
  parties: Pick<PartiesRepository, 'findLastArchivedAt'>
  log: FastifyBaseLogger
  // called once per tick when the open sessions the playing page shows changed
  onChanged: () => void
  read?: typeof readLanServerDb
}

// The lan-server's texts have no length limit, and one over the column's would make every tick fail.
const cut = (value: string, length = ETI_TEXT_LENGTH) => value.slice(0, length)

// The lan-server leaves a field it doesn't know empty, which LanLoft stores as unknown.
const orNull = (value: string) => (value === '' ? null : cut(value))

const toPlayer = (player: LanServerPlayer) => ({
  source: EtiPlayerSource.LAN_SERVER,
  sourceKey: player.uid,
  // the page needs a name, so a player without a nickname shows its machine
  name: cut(player.nickname || player.hostname || player.uid),
  ip: cut(player.ipAddress, ETI_IP_LENGTH),
  hostname: orNull(player.hostname),
  macAddress: orNull(player.macAddress),
  cpu: orNull(player.cpu),
  gpu: orNull(player.gpu),
  mainboard: orNull(player.mainboard),
  osEdition: orNull(player.osEdition),
  ramGb: player.ramGb === 0 ? null : player.ramGb,
  firstSeenAt: player.firstSeen,
  lastSeenAt: player.lastSeen,
})

// The lan-server leaves a session open for good when it misses its end, so an open one that the player's next
// session follows ends at that one's start. It happens before the archive check, so such a session of an archived
// party is not copied as open again. The reader picks the next session by its start, the guard keeps an end before
// the start out of the table should that ever change.
const withEnd = (session: LanServerSession) => {
  if (
    session.endedAt !== null ||
    session.nextStartedAt === null ||
    session.nextStartedAt < session.startedAt
  ) {
    return session
  }
  const durationSeconds = Math.round(
    (session.nextStartedAt.getTime() - session.startedAt.getTime()) / 1000,
  )
  return { ...session, endedAt: session.nextStartedAt, durationSeconds }
}

// Compared as a sorted list of keys, so the same sessions in another order count as unchanged.
const snapshotKey = (summary: OpenSessionSummary[]) =>
  summary
    .map((entry) =>
      JSON.stringify([
        entry.playerId,
        entry.player,
        entry.etiGameId.toLowerCase(),
      ]),
    )
    .sort()
    .join('\n')

// Copies the lan-server's players and game sessions into the eti tables, so its players show on the playing page.
export default class LanServerSync {
  private intervalId: NodeJS.Timeout | null = null

  private syncing?: Promise<void>

  // The warnings are logged once when the state starts, so a missing file doesn't fill the log every 5 seconds.
  private isFailing = false

  private isResetWarned = false

  private warnedLongUids = new Set<string>()

  // The players are read whole on every tick, so an unreadable one is counted again each time; the warning follows the
  // count instead of every tick.
  private skippedRows = 0

  // A skipped session lies below the highest stored id once a later one was copied, so the next ticks read it again by
  // its id until it is readable, and so does one whose player row was unreadable or not there yet. Only kept in
  // memory: a restart reads from the highest stored id and loses them.
  private skippedSessionIds: number[] = []

  // While above 0 no tick starts, see pause.
  private pauses = 0

  // The row last upserted per uid, so a tick skips the players that didn't change instead of writing every one of
  // them every 5 seconds. Only the archive and a restore replace players, so it holds until the cutoff changes, a
  // pause ends or a tick fails.
  private storedPlayers = new Map<string, { id: number; rowKey: string }>()

  private storedCutoff: Date | null = null

  private read: typeof readLanServerDb

  constructor(
    private path: string,
    private deps: LanServerSyncDeps,
  ) {
    this.read = deps.read ?? readLanServerDb
  }

  private async tick() {
    const { players, sessions, parties, log } = this.deps
    const [cutoff, afterSessionId, openSessionIds] = await Promise.all([
      parties.findLastArchivedAt(),
      sessions.findMaxLanServerSessionId(),
      sessions.findOpenLanServerSessionIds(),
    ])

    // The archive wipes the players, so the stored ids of an earlier party point nowhere.
    if (cutoff?.getTime() !== this.storedCutoff?.getTime()) {
      this.storedPlayers.clear()
      this.storedCutoff = cutoff
    }

    const source = this.read(this.path, {
      afterSessionId,
      openSessionIds,
      skippedSessionIds: this.skippedSessionIds,
    })
    this.skippedSessionIds = source.skippedSessionIds
    if (source.skippedRows !== this.skippedRows) {
      if (source.skippedRows > 0) {
        log.warn(
          { skippedRows: source.skippedRows },
          'Skipped unreadable rows of the lan-server database',
        )
      } else {
        log.info('The lan-server database has no unreadable rows anymore')
      }
      this.skippedRows = source.skippedRows
    }

    // A fresh database starts its ids at 1 again, below the stored ones, so the new sessions would never be read.
    if (source.maxSessionId < afterSessionId) {
      if (!this.isResetWarned) {
        this.isResetWarned = true
        log.warn(
          { maxSessionId: source.maxSessionId, afterSessionId },
          'The lan-server database was reset, archive the party or restart with a cleared database to sync again',
        )
      }
      return
    }
    this.isResetWarned = false

    const before = snapshotKey(await sessions.findOpenSummary())

    // A session that ended before the last archive belongs to the archived party, one still open at it is copied
    // with its real start, so whoever plays through the archive shows again.
    const keptSessions = source.sessions
      .map(withEnd)
      .filter(
        (session) =>
          cutoff === null ||
          session.endedAt === null ||
          session.endedAt >= cutoff,
      )
    const keptUids = new Set(keptSessions.map((session) => session.uid))

    // last_seen only drops a player of the archived party, a player with a kept session plays now, whenever the
    // lan-server saw it last.
    const playerIds = new Map<string, number>()
    for (const player of source.players) {
      if (cutoff && player.lastSeen < cutoff && !keptUids.has(player.uid)) {
        continue
      }
      // Strict MariaDB rejects a key longer than its column, which would stop every tick. A cut key could merge two
      // players, so such a player is skipped, and its sessions with it as they find no player id.
      if (player.uid.length > ETI_TEXT_LENGTH) {
        if (!this.warnedLongUids.has(player.uid)) {
          this.warnedLongUids.add(player.uid)
          log.warn(
            { uid: cut(player.uid, 50), length: player.uid.length },
            'Skipped a lan-server player whose uid is longer than its column',
          )
        }
        continue
      }
      const row = toPlayer(player)
      const rowKey = JSON.stringify(row)
      const stored = this.storedPlayers.get(player.uid)
      if (stored?.rowKey === rowKey) {
        playerIds.set(player.uid, stored.id)
        continue
      }
      const id = await players.upsert(row)
      this.storedPlayers.set(player.uid, { id, rowKey })
      playerIds.set(player.uid, id)
    }

    // A session whose player the reader skipped (an unreadable date) or doesn't have yet would be dropped for good once
    // a later session moves the cursor past it, so it is read again with the skipped ones until its player is there.
    // A player that was read but left out on purpose (a uid longer than its column) takes its sessions with it.
    const readUids = new Set(source.players.map((player) => player.uid))
    const waitingSessionIds: number[] = []
    const copied: (EtiGameSessionNew & { lanServerSessionId: number })[] = []
    for (const session of keptSessions) {
      const playerId = playerIds.get(session.uid)
      if (playerId === undefined && !readUids.has(session.uid)) {
        waitingSessionIds.push(session.id)
        continue
      }
      // A session without a game plays nothing: stored as game '' it would hide the player from the page, while still
      // counting as its one open session. The session before it has its end from withEnd all the same.
      if (playerId === undefined || session.gameId === '') {
        continue
      }
      copied.push({
        playerId,
        // The lan-server reports its game ids in upper case, while `games.etiId` is lower case.
        etiGameId: cut(session.gameId).toLowerCase(),
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        // an open session has no duration yet, the source reports 0 for it
        durationSeconds:
          session.endedAt === null ? null : session.durationSeconds,
        lanServerSessionId: session.id,
      })
    }
    await sessions.upsertLanServerSessions(copied)
    await sessions.endSupersededOpenSessions()
    this.skippedSessionIds = [...this.skippedSessionIds, ...waitingSessionIds]

    const after = snapshotKey(await sessions.findOpenSummary())
    if (after !== before) {
      this.deps.onChanged()
    }
  }

  private async run() {
    try {
      await this.tick()
      if (this.isFailing) {
        this.isFailing = false
        this.deps.log.info('Syncing the lan-server database works again')
      }
    } catch (error) {
      // a missing file, a lock or a schema mismatch, which the next tick tries again; it writes every player again
      // then, in case a stored id was the cause
      this.storedPlayers.clear()
      if (!this.isFailing) {
        this.isFailing = true
        this.deps.log.warn(
          { err: error },
          'Syncing the lan-server database failed',
        )
      }
    }
  }

  // never rejects; a sync that is still running is awaited instead of started a second time, and none starts while
  // paused, the next tick after the pause catches up
  public async syncNow() {
    if (this.pauses > 0) {
      return
    }
    this.syncing ??= this.run().finally(() => {
      this.syncing = undefined
    })
    await this.syncing
  }

  // Runs work while no tick runs: it waits for a running tick and keeps new ones from starting until work settled.
  // The archive needs it, as a tick that read the cutoff before the wipe would copy the wiped players and sessions
  // back after it. The work may replace the players (a restore keeps the cutoff of a backup from the same party but
  // gives the rows other ids), so the next tick writes every player again instead of trusting the stored ids, which
  // would file sessions under someone else.
  public async pause<T>(work: () => Promise<T>): Promise<T> {
    this.pauses += 1
    try {
      await this.syncing
      return await work()
    } finally {
      this.storedPlayers.clear()
      this.pauses -= 1
    }
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.syncNow()
    }, LAN_SERVER_SYNC_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.syncing
  }
}
