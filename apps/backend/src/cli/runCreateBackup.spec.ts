import { describe, expect, it, vi } from 'vitest'
import createTestConfig from '../../tests/setup/createTestConfig'
import type { DatabaseLockResult } from '../services/backup/databaseLock'
import { StorageFullError } from '../services/storage/assertBackupFits'
import { runCreateBackup } from './runCreateBackup'

const setup = (
  assertFits: () => Promise<void>,
  lockResult?: DatabaseLockResult,
) => {
  const create = vi.fn(async () => undefined)
  const log = vi.fn<(message: string) => void>()
  const release = vi.fn(async () => undefined)
  const lock = vi.fn(
    async (): Promise<DatabaseLockResult> =>
      lockResult ?? { status: 'held', release },
  )
  return {
    create,
    log,
    lock,
    release,
    run: () =>
      runCreateBackup('/mnt/stick/backup.tar.gz', {
        config: createTestConfig({ uploadPath: '/uploads' }),
        query: async () => [],
        log,
        assertFits,
        create,
        lock,
      }),
  }
}

describe('runCreateBackup', () => {
  it('exits 1 when the backup does not fit', async () => {
    const { run, create, log } = setup(async () => {
      throw new StorageFullError(2 * 1024 ** 3, 1024 ** 3)
    })

    expect(await run()).toBe(1)
    expect(create).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith(expect.stringContaining('2.0 GiB'))
  })

  it('exits 0 and writes the archive when it fits', async () => {
    const assertFits = vi.fn(async () => undefined)
    const { run, create } = setup(assertFits)

    expect(await run()).toBe(0)
    expect(assertFits).toHaveBeenCalledWith(
      expect.objectContaining({
        uploadDir: '/uploads',
        archiveDir: '/mnt/stick',
      }),
    )
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('rethrows any other failure', async () => {
    const { run, create } = setup(async () => {
      throw new Error('database down')
    })

    await expect(run()).rejects.toThrow('database down')
    expect(create).not.toHaveBeenCalled()
  })

  it('holds the lock of the database while it writes the archive and releases it after', async () => {
    const { run, create, lock, release } = setup(async () => undefined)
    create.mockImplementation(async () => {
      expect(release).not.toHaveBeenCalled()
    })

    expect(await run()).toBe(0)
    expect(lock).toHaveBeenCalledWith(
      expect.objectContaining({ database: expect.any(String) as string }),
    )
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('releases the lock when the backup fails', async () => {
    const { run, create, release } = setup(async () => undefined)
    create.mockRejectedValue(new Error('dump failed'))

    await expect(run()).rejects.toThrow('dump failed')
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('exits 1 without writing anything while a restore runs', async () => {
    const { run, create, log } = setup(async () => undefined, {
      status: 'refused',
      reason: 'restoreRunning',
    })

    expect(await run()).toBe(1)
    expect(create).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith(expect.stringContaining('being restored'))
  })
})
