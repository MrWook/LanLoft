import { describe, expect, it, vi } from 'vitest'
import createTestConfig from '../../tests/setup/createTestConfig'
import { StorageFullError } from '../services/storage/assertBackupFits'
import { runCreateBackup } from './runCreateBackup'

const setup = (assertFits: () => Promise<void>) => {
  const create = vi.fn(async () => undefined)
  const log = vi.fn<(message: string) => void>()
  return {
    create,
    log,
    run: () =>
      runCreateBackup('/mnt/stick/backup.tar.gz', {
        config: createTestConfig({ uploadPath: '/uploads' }),
        query: async () => [],
        log,
        assertFits,
        create,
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
})
