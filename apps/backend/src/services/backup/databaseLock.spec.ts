import { randomUUID } from 'node:crypto'
import mysql from 'mysql2/promise'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import type { DatabaseConnection } from './databaseClient'
import {
  BACKUP_SLOTS,
  holdBackupLock,
  holdRestoreLock,
  type DatabaseLockResult,
} from './databaseLock'

const server = () => ({
  host: process.env.TEST_DB_HOST!,
  port: Number(process.env.TEST_DB_PORT),
  user: process.env.TEST_DB_USER!,
  password: process.env.TEST_DB_PASSWORD!,
})

// The user locks of MariaDB are server wide and named after the database, so every case gets an empty database of its
// own (the test user may create the `isolated_*` ones) and never meets the locks of another case or spec.
describe('databaseLock on MariaDB', () => {
  const created: string[] = []
  const held: DatabaseLockResult[] = []

  const newDatabase = async (): Promise<DatabaseConnection> => {
    const name = `isolated_${randomUUID().replaceAll('-', '')}`
    const admin = await mysql.createConnection(server())
    await admin.query(`CREATE DATABASE \`${name}\``)
    await admin.end()
    created.push(name)
    return { ...server(), database: name }
  }

  const hold = async (
    take: (connection: DatabaseConnection) => Promise<DatabaseLockResult>,
    connection: DatabaseConnection,
  ) => {
    const result = await take(connection)
    held.push(result)
    return result
  }

  const release = async (result: DatabaseLockResult) => {
    if (result.status === 'held') {
      await result.release()
    }
  }

  afterEach(async () => {
    await Promise.all(held.map(release))
    held.length = 0
  })

  afterAll(async () => {
    const admin = await mysql.createConnection(server())
    for (const name of created) {
      await admin.query(`DROP DATABASE \`${name}\``)
    }
    await admin.end()
  })

  it('lets several backups run at once', async () => {
    const connection = await newDatabase()

    expect((await hold(holdBackupLock, connection)).status).toBe('held')
    expect((await hold(holdBackupLock, connection)).status).toBe('held')
  })

  it('refuses a restore while a backup runs, and allows it once the backup released its lock', async () => {
    const connection = await newDatabase()
    const backup = await hold(holdBackupLock, connection)

    expect(await hold(holdRestoreLock, connection)).toEqual({
      status: 'refused',
      reason: 'backupRunning',
    })

    await release(backup)
    expect((await hold(holdRestoreLock, connection)).status).toBe('held')
  })

  it('refuses a backup and a second restore while a restore runs', async () => {
    const connection = await newDatabase()
    expect((await hold(holdRestoreLock, connection)).status).toBe('held')

    expect(await hold(holdBackupLock, connection)).toEqual({
      status: 'refused',
      reason: 'restoreRunning',
    })
    expect(await hold(holdRestoreLock, connection)).toEqual({
      status: 'refused',
      reason: 'restoreRunning',
    })
  })

  it('leaves no slot taken by a refused backup', async () => {
    const connection = await newDatabase()
    const restore = await hold(holdRestoreLock, connection)
    await hold(holdBackupLock, connection)
    await release(restore)

    // The refused backup closed its connection and with it the slot it had taken
    expect((await hold(holdRestoreLock, connection)).status).toBe('held')
  })

  it('refuses a backup beyond the slots', async () => {
    const connection = await newDatabase()
    for (let slot = 0; slot < BACKUP_SLOTS; slot += 1) {
      expect((await hold(holdBackupLock, connection)).status).toBe('held')
    }

    expect(await hold(holdBackupLock, connection)).toEqual({
      status: 'refused',
      reason: 'backupRunning',
    })
  })

  it('never lets a backup and a restore that start at once both run', async () => {
    const connection = await newDatabase()

    const results = await Promise.all([
      hold(holdBackupLock, connection),
      hold(holdRestoreLock, connection),
    ])

    expect(
      results.filter((result) => result.status === 'held').length,
    ).toBeLessThanOrEqual(1)
  })

  it('keeps the locks of two databases apart', async () => {
    expect((await hold(holdBackupLock, await newDatabase())).status).toBe(
      'held',
    )

    expect((await hold(holdRestoreLock, await newDatabase())).status).toBe(
      'held',
    )
  })
})
