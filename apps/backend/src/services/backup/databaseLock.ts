import { createHash } from 'node:crypto'
import mysql from 'mysql2/promise'
import type { DatabaseConnection } from './databaseClient'

// The in-process flags of restoreLock.ts only see the backups and restores of the server. A backup or restore of the
// command line runs in a process of its own, so all of them also hold a user lock of MariaDB (GET_LOCK), which every
// process connected to the same database sees. A user lock belongs to its connection and outlives the DROP TABLE of an
// import, and it is released when the connection closes, so a process that dies leaves no lock behind.
//
// GET_LOCK has no shared mode, so each backup takes one of BACKUP_SLOTS locks of its own and a restore one lock of its
// own. Each takes its lock first and then checks the other kind: of a backup and a restore that start at once, at least
// one sees the other and steps back, so they never both run.
export const BACKUP_SLOTS = 16

export type DatabaseLockRefusal = 'restoreRunning' | 'backupRunning'

export type DatabaseLockResult =
  | { status: 'held'; release: () => Promise<void> }
  | { status: 'refused'; reason: DatabaseLockRefusal }

// A user lock is server wide, so its name carries the database: two installs on one MariaDB lock apart. The hash keeps
// the name within the 64 characters MariaDB allows.
const lockPrefix = (database: string): string =>
  `lanloft:${createHash('sha256').update(database).digest('hex').slice(0, 24)}`

const restoreLockName = (database: string): string =>
  `${lockPrefix(database)}:restore`

const backupLockName = (database: string, slot: number): string =>
  `${lockPrefix(database)}:backup:${slot}`

const readNumber = (rows: unknown): number | null => {
  if (!Array.isArray(rows)) {
    return null
  }
  const row: unknown = rows.at(0)
  if (typeof row !== 'object' || row === null || !('result' in row)) {
    return null
  }
  return typeof row.result === 'number' ? row.result : null
}

const tryLock = async (
  session: mysql.Connection,
  name: string,
): Promise<boolean> => {
  // A timeout of 0 answers at once, 1 for the lock, 0 when another connection holds it
  const [rows] = await session.query('SELECT GET_LOCK(?, 0) AS result', [name])
  return readNumber(rows) === 1
}

const isFree = async (
  session: mysql.Connection,
  name: string,
): Promise<boolean> => {
  const [rows] = await session.query('SELECT IS_FREE_LOCK(?) AS result', [name])
  return readNumber(rows) === 1
}

const openSession = (connection: DatabaseConnection) =>
  mysql.createConnection({
    host: connection.host,
    port: connection.port,
    user: connection.user,
    password: connection.password,
    database: connection.database,
  })

const holdWith = async (
  connection: DatabaseConnection,
  acquire: (session: mysql.Connection) => Promise<DatabaseLockRefusal | null>,
): Promise<DatabaseLockResult> => {
  const session = await openSession(connection)
  // The connection sits idle while the backup or restore runs, and a fatal error on it (a restart of MariaDB) is
  // emitted as an event: without a listener it would crash the server. The lock is gone with the connection, and the
  // queries of the backup or restore fail on their own.
  session.on('error', () => undefined)
  let refusal: DatabaseLockRefusal | null
  try {
    refusal = await acquire(session)
  } catch (error) {
    await session.end()
    throw error
  }
  if (refusal !== null) {
    // Closing the connection releases whatever it took on the way
    await session.end()
    return { status: 'refused', reason: refusal }
  }
  const release = { isReleased: false }
  return {
    status: 'held',
    release: async () => {
      if (release.isReleased) {
        return
      }
      release.isReleased = true
      try {
        await session.end()
      } catch {
        // A connection that fails to close is gone, and MariaDB released its locks with it
      }
    },
  }
}

// Held while a backup or an export reads the database and the uploads; refused while a restore runs. More backups at
// once than there are slots are refused as well, as a backup that holds no slot would not stop a restore.
export const holdBackupLock = (
  connection: DatabaseConnection,
): Promise<DatabaseLockResult> =>
  holdWith(connection, async (session) => {
    for (let slot = 0; slot < BACKUP_SLOTS; slot += 1) {
      const isTaken = await tryLock(
        session,
        backupLockName(connection.database, slot),
      )
      if (isTaken) {
        const isRestoreFree = await isFree(
          session,
          restoreLockName(connection.database),
        )
        return isRestoreFree ? null : 'restoreRunning'
      }
    }
    return 'backupRunning'
  })

// Held while a restore replaces the database and the uploads; refused while another restore or any backup runs.
export const holdRestoreLock = (
  connection: DatabaseConnection,
): Promise<DatabaseLockResult> =>
  holdWith(connection, async (session) => {
    const isTaken = await tryLock(session, restoreLockName(connection.database))
    if (!isTaken) {
      return 'restoreRunning'
    }
    for (let slot = 0; slot < BACKUP_SLOTS; slot += 1) {
      const isSlotFree = await isFree(
        session,
        backupLockName(connection.database, slot),
      )
      if (!isSlotFree) {
        return 'backupRunning'
      }
    }
    return null
  })
