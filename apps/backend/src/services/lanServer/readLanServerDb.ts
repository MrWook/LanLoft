import { DatabaseSync } from 'node:sqlite'
import parseLanServerTime from './parseLanServerTime'

export class LanServerSchemaError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LanServerSchemaError'
  }
}

export interface LanServerPlayer {
  uid: string
  nickname: string
  hostname: string
  ipAddress: string
  macAddress: string
  cpu: string
  gpu: string
  ramGb: number
  mainboard: string
  osEdition: string
  firstSeen: Date
  lastSeen: Date
}

export interface LanServerSession {
  id: number
  uid: string
  gameId: string
  startedAt: Date
  endedAt: Date | null
  durationSeconds: number
  // the start of the player's next session by start time, read for an open session only, null when there is none
  nextStartedAt: Date | null
}

type Row = Record<string, unknown>

// Only the columns that are selected below are listed: clan_tag is not read.
const REQUIRED_COLUMNS = {
  players: [
    'uid',
    'nickname',
    'hostname',
    'ip_address',
    'mac_address',
    'cpu',
    'gpu',
    'ram_gb',
    'mainboard',
    'os_edition',
    'first_seen',
    'last_seen',
  ],
  game_sessions: [
    'id',
    'uid',
    'game_id',
    'started_at',
    'ended_at',
    'duration_s',
  ],
}

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function numberOrZero(value: unknown) {
  return value === null || value === undefined ? 0 : Number(value)
}

function assertSchema(db: DatabaseSync) {
  for (const [table, required] of Object.entries(REQUIRED_COLUMNS)) {
    const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Row[]
    if (rows.length === 0) {
      throw new LanServerSchemaError(`Table ${table} is missing`)
    }
    const present = new Set(rows.map((row) => String(row.name)))
    const missing = required.filter((column) => !present.has(column))
    if (missing.length > 0) {
      throw new LanServerSchemaError(
        `Table ${table} lacks the column(s) ${missing.join(', ')}`,
      )
    }
  }
}

// The lan-server leaves a session open for good when it misses its end, so the start of the player's next session
// tells the sync when an open one ended. The next session is the one that starts next, ties broken by id: the ids
// need not follow the starts, and an end taken from a session that started earlier would come before the start.
function addNextStarts(db: DatabaseSync, sessions: LanServerSession[]) {
  const open = sessions.filter((session) => session.endedAt === null)
  if (open.length === 0) {
    return
  }
  const uids = [...new Set(open.map((session) => session.uid))]
  const rows = db
    .prepare(
      `SELECT id, uid, started_at FROM game_sessions WHERE uid IN (${uids.map(() => '?').join(', ')})`,
    )
    .all(...uids) as Row[]
  const startsByUid = new Map<string, { id: number; startedAt: Date }[]>()
  for (const row of rows) {
    const startedAt = parseLanServerTime(row.started_at as string | null)
    // An unreadable start only leaves no end for the session before it, its own row counts as skipped.
    if (!(startedAt instanceof Date)) {
      continue
    }
    const uid = text(row.uid)
    const starts = startsByUid.get(uid) ?? []
    starts.push({ id: Number(row.id), startedAt })
    startsByUid.set(uid, starts)
  }
  for (const session of open) {
    let next: { id: number; startedAt: Date } | undefined
    for (const candidate of startsByUid.get(session.uid) ?? []) {
      const isAfter =
        candidate.startedAt > session.startedAt ||
        (candidate.startedAt.getTime() === session.startedAt.getTime() &&
          candidate.id > session.id)
      const isEarlier =
        next === undefined ||
        candidate.startedAt < next.startedAt ||
        (candidate.startedAt.getTime() === next.startedAt.getTime() &&
          candidate.id < next.id)
      if (isAfter && isEarlier) {
        next = candidate
      }
    }
    session.nextStartedAt = next?.startedAt ?? null
  }
}

export default function readLanServerDb(
  path: string,
  // The open sessions and the skipped ones lie below afterSessionId, but may still change: an open one ends, and a row
  // the lan-server rewrites may become readable
  query: {
    afterSessionId: number
    openSessionIds: number[]
    skippedSessionIds: number[]
  },
): {
  players: LanServerPlayer[]
  sessions: LanServerSession[]
  maxSessionId: number
  skippedRows: number
  skippedSessionIds: number[]
} {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    // The lan-server writes in WAL mode while we read. One read transaction
    // gives all queries one snapshot, so maxSessionId never lies ahead of the
    // sessions that were read.
    db.exec('BEGIN')
    assertSchema(db)
    let skippedRows = 0

    const players: LanServerPlayer[] = []
    const playerRows = db
      .prepare(
        'SELECT uid, nickname, hostname, ip_address, mac_address, cpu, gpu, ram_gb, mainboard, os_edition, first_seen, last_seen FROM players',
      )
      .all() as Row[]
    for (const row of playerRows) {
      const firstSeen = parseLanServerTime(row.first_seen as string | null)
      const lastSeen = parseLanServerTime(row.last_seen as string | null)
      if (!(firstSeen instanceof Date) || !(lastSeen instanceof Date)) {
        skippedRows += 1
        continue
      }
      players.push({
        uid: text(row.uid),
        nickname: text(row.nickname),
        hostname: text(row.hostname),
        ipAddress: text(row.ip_address),
        macAddress: text(row.mac_address),
        cpu: text(row.cpu),
        gpu: text(row.gpu),
        ramGb: numberOrZero(row.ram_gb),
        mainboard: text(row.mainboard),
        osEdition: text(row.os_edition),
        firstSeen,
        lastSeen,
      })
    }

    const rereadIds = [
      ...new Set([...query.openSessionIds, ...query.skippedSessionIds]),
    ]
    const placeholders = rereadIds.map(() => '?').join(', ')
    const where =
      rereadIds.length > 0 ? `id > ? OR id IN (${placeholders})` : 'id > ?'
    const sessionRows = db
      .prepare(
        `SELECT id, uid, game_id, started_at, ended_at, duration_s FROM game_sessions WHERE ${where} ORDER BY id`,
      )
      .all(query.afterSessionId, ...rereadIds) as Row[]
    const sessions: LanServerSession[] = []
    const skippedSessionIds: number[] = []
    for (const row of sessionRows) {
      const startedAt = parseLanServerTime(row.started_at as string | null)
      const endedAt = parseLanServerTime(row.ended_at as string | null)
      if (!(startedAt instanceof Date) || endedAt === 'invalid') {
        skippedRows += 1
        skippedSessionIds.push(Number(row.id))
        continue
      }
      sessions.push({
        id: Number(row.id),
        uid: text(row.uid),
        gameId: text(row.game_id),
        startedAt,
        endedAt,
        durationSeconds: numberOrZero(row.duration_s),
        nextStartedAt: null,
      })
    }
    addNextStarts(db, sessions)

    const maxRow = db
      .prepare('SELECT MAX(id) AS maxId FROM game_sessions')
      .get() as Row | undefined
    db.exec('COMMIT')
    return {
      players,
      sessions,
      maxSessionId: numberOrZero(maxRow?.maxId),
      skippedRows,
      skippedSessionIds,
    }
  } finally {
    db.close()
  }
}
