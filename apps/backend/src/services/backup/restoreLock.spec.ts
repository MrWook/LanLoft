import { afterEach, describe, expect, it, vi } from 'vitest'
import { holdBackupLock } from './databaseLock'
import {
  acquireRestoreLock,
  isBackupRunning,
  releaseRestoreLock,
  startBackup,
  startSharedBackup,
} from './restoreLock'

vi.mock('./databaseLock', () => ({ holdBackupLock: vi.fn() }))

const connection = {
  user: 'lanloft',
  password: 'secret',
  host: 'db',
  port: 3306,
  database: 'lanloft',
}

describe('restoreLock', () => {
  afterEach(() => {
    releaseRestoreLock()
  })

  it('counts backups until each one finished, once', () => {
    const finishFirst = startBackup()
    const finishSecond = startBackup()

    finishFirst?.()
    finishFirst?.()
    const isRunningAfterFirst = isBackupRunning()
    finishSecond?.()

    expect(isRunningAfterFirst).toBe(true)
    expect(isBackupRunning()).toBe(false)
  })

  it('starts no backup while a restore runs', () => {
    acquireRestoreLock()

    expect(startBackup()).toBeNull()
    expect(isBackupRunning()).toBe(false)
  })

  describe('startSharedBackup', () => {
    it('counts the backup and holds the lock of the database until it finished', async () => {
      const release = vi.fn(async () => undefined)
      vi.mocked(holdBackupLock).mockResolvedValue({ status: 'held', release })

      const backup = await startSharedBackup(connection)
      const isRunning = isBackupRunning()
      if (backup.status === 'started') {
        await backup.finish()
      }

      expect(backup.status).toBe('started')
      expect(holdBackupLock).toHaveBeenCalledWith(connection)
      expect(isRunning).toBe(true)
      expect(isBackupRunning()).toBe(false)
      expect(release).toHaveBeenCalledOnce()
    })

    it('counts nothing when the lock of the database refuses', async () => {
      vi.mocked(holdBackupLock).mockResolvedValue({
        status: 'refused',
        reason: 'restoreRunning',
      })

      expect(await startSharedBackup(connection)).toEqual({
        status: 'refused',
        reason: 'restoreRunning',
      })
      expect(isBackupRunning()).toBe(false)
    })

    it('counts nothing when the lock of the database fails', async () => {
      vi.mocked(holdBackupLock).mockRejectedValue(new Error('database down'))

      await expect(startSharedBackup(connection)).rejects.toThrow(
        'database down',
      )
      expect(isBackupRunning()).toBe(false)
    })

    it('asks no lock of the database while a restore of this server runs', async () => {
      vi.mocked(holdBackupLock).mockClear()
      acquireRestoreLock()

      expect(await startSharedBackup(connection)).toEqual({
        status: 'refused',
        reason: 'restoreRunning',
      })
      expect(holdBackupLock).not.toHaveBeenCalled()
    })
  })
})
