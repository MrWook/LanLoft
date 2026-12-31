import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export type FixturePlayer = Partial<{
  uid: string
  nickname: string | null
  hostname: string | null
  ipAddress: string | null
  macAddress: string | null
  cpu: string | null
  gpu: string | null
  ramGb: number | null
  mainboard: string | null
  osEdition: string | null
  firstSeen: string | null
  lastSeen: string | null
}>

export interface FixtureSession {
  id?: number
  uid?: string
  gameId?: string
  startedAt?: string | null
  endedAt?: string | null
  durationSeconds?: number | null
}

export interface FixtureOptions {
  players?: FixturePlayer[]
  sessions?: FixtureSession[]
  omitTable?: 'players' | 'game_sessions'
  omitColumn?: { table: 'players' | 'game_sessions'; column: string }
}

const PLAYER_COLUMNS = [
  'uid TEXT PRIMARY KEY',
  'nickname TEXT',
  'clan_tag TEXT',
  'hostname TEXT',
  'ip_address TEXT',
  'mac_address TEXT',
  'cpu TEXT',
  'gpu TEXT',
  'ram_gb INTEGER',
  'mainboard TEXT',
  'os_edition TEXT',
  'first_seen TEXT',
  'last_seen TEXT',
]

const SESSION_COLUMNS = [
  'id INTEGER PRIMARY KEY AUTOINCREMENT',
  'uid TEXT',
  'game_id TEXT',
  'started_at TEXT',
  'ended_at TEXT',
  'duration_s INTEGER',
]

function withoutColumn(columns: string[], omitted?: string) {
  return columns.filter((column) => column.split(' ')[0] !== omitted)
}

// Returns the path of a fresh lan-server database and a function that removes it.
export default function createLanServerDb(options: FixtureOptions = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'lan-server-'))
  const path = join(directory, 'players.db')
  const db = new DatabaseSync(path)
  try {
    const omitted = options.omitColumn
    if (options.omitTable !== 'players') {
      const columns = withoutColumn(
        PLAYER_COLUMNS,
        omitted?.table === 'players' ? omitted.column : undefined,
      )
      db.exec(`CREATE TABLE players(${columns.join(', ')})`)
    }
    if (options.omitTable !== 'game_sessions') {
      const columns = withoutColumn(
        SESSION_COLUMNS,
        omitted?.table === 'game_sessions' ? omitted.column : undefined,
      )
      db.exec(`CREATE TABLE game_sessions(${columns.join(', ')})`)
    }
    if (options.omitTable !== 'players' && !omitted) {
      const insert = db.prepare(
        'INSERT INTO players(uid, nickname, hostname, ip_address, mac_address, cpu, gpu, ram_gb, mainboard, os_edition, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      for (const player of options.players ?? []) {
        insert.run(
          player.uid ?? 'uid-1',
          player.nickname === undefined ? 'Nick' : player.nickname,
          player.hostname === undefined ? 'PC-1' : player.hostname,
          player.ipAddress === undefined ? '10.0.0.1' : player.ipAddress,
          player.macAddress === undefined ? 'aa:bb' : player.macAddress,
          player.cpu === undefined ? 'cpu' : player.cpu,
          player.gpu === undefined ? 'gpu' : player.gpu,
          player.ramGb === undefined ? 16 : player.ramGb,
          player.mainboard === undefined ? 'board' : player.mainboard,
          player.osEdition === undefined ? 'Windows 11' : player.osEdition,
          player.firstSeen === undefined
            ? '2026-11-26 08:00:00'
            : player.firstSeen,
          player.lastSeen === undefined
            ? '2026-11-26 09:00:00'
            : player.lastSeen,
        )
      }
    }
    if (options.omitTable !== 'game_sessions' && !omitted) {
      const insert = db.prepare(
        'INSERT INTO game_sessions(id, uid, game_id, started_at, ended_at, duration_s) VALUES (?, ?, ?, ?, ?, ?)',
      )
      for (const session of options.sessions ?? []) {
        insert.run(
          session.id ?? null,
          session.uid ?? 'uid-1',
          session.gameId ?? 'CSGO',
          session.startedAt === undefined
            ? '2026-11-26 08:26:21.634937882 +0000 UTC m=+51.88'
            : session.startedAt,
          session.endedAt === undefined ? null : session.endedAt,
          session.durationSeconds === undefined ? 0 : session.durationSeconds,
        )
      }
    }
  } finally {
    db.close()
  }
  return {
    path,
    remove: () => {
      rmSync(directory, { recursive: true, force: true })
    },
  }
}
