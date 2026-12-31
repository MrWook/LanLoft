import fs from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import { createBackup } from '../../../services/backup/createBackup'
import { StorageFullError } from '../../../services/storage/assertBackupFits'
import * as assertBackupFitsModule from '../../../services/storage/assertBackupFits'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  acquireRestoreLock,
  isBackupRunning,
  releaseRestoreLock,
} from '../../../services/backup/restoreLock'
import { holdBackupLock } from '../../../services/backup/databaseLock'
import backupRoute from './backup.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../../services/backup/createBackup')
// The real lock is a user lock of the test server's MariaDB, which another spec could hold meanwhile
vi.mock('../../../services/backup/databaseLock', () => ({
  holdBackupLock: vi.fn(),
  holdRestoreLock: vi.fn(),
}))

const mockBackup = (output: string) => {
  vi.mocked(createBackup).mockImplementation(async ({ target }) => {
    await fs.promises.writeFile(target, output)
  })
}

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.register(backupRoute)
  return app
}

// Captures the temporary directory the route creates
const spyOnDirectory = () => {
  const mkdtempSpy = vi.spyOn(fs.promises, 'mkdtemp')
  return () => mkdtempSpy.mock.settledResults[0].value as string
}

const releaseDatabaseLock = vi.fn(async () => undefined)

describe('GET /admin/settings/backup', () => {
  beforeEach(() => {
    releaseDatabaseLock.mockClear()
    vi.mocked(holdBackupLock).mockResolvedValue({
      status: 'held',
      release: releaseDatabaseLock,
    })
    // the free space of the machine that runs the spec must not decide the outcome
    vi.spyOn(assertBackupFitsModule, 'assertBackupFits').mockResolvedValue(
      undefined,
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.mocked(createBackup).mockReset()
  })

  it('should be audited and need its own permission', async () => {
    const configs: unknown[] = []
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.addHook('onRoute', ({ config }) => {
      configs.push(config)
    })
    await app.register(backupRoute)

    expect(configs).not.toHaveLength(0)
    for (const config of configs) {
      expect(config).toMatchObject({ name: 'settingsBackup', audit: true })
    }
  })

  it('should send the archive and delete it afterwards', async () => {
    mockBackup('archive-bytes')
    const getDirectory = spyOnDirectory()
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('archive-bytes')
    expect(response.headers['content-type']).toContain('application/gzip')
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="lanloft-backup-\d{4}-\d{2}-\d{2}-\d{4}\.tar\.gz"$/,
    )
    expect(createBackup).toHaveBeenCalledWith(
      expect.objectContaining({
        connection: expect.objectContaining({ user: 'test' }) as unknown,
        version: 'dev',
      }),
    )
    await vi.waitFor(() => {
      expect(fs.existsSync(getDirectory())).toBe(false)
    })
  })

  it('should refuse a backup that does not fit before it writes anything', async () => {
    vi.spyOn(assertBackupFitsModule, 'assertBackupFits').mockRejectedValue(
      new StorageFullError(2048, 1024),
    )
    const mkdtempSpy = vi.spyOn(fs.promises, 'mkdtemp')
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(mkdtempSpy).not.toHaveBeenCalled()
    expect(createBackup).not.toHaveBeenCalled()
  })

  it('should refuse a backup while a restore runs', async () => {
    acquireRestoreLock()
    const mkdtempSpy = vi.spyOn(fs.promises, 'mkdtemp')
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })
    releaseRestoreLock()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.restoreRunning)
    expect(mkdtempSpy).not.toHaveBeenCalled()
    expect(createBackup).not.toHaveBeenCalled()
  })

  it('should count as a running backup while the archive is written', async () => {
    const running: boolean[] = []
    vi.mocked(createBackup).mockImplementation(async ({ target }) => {
      running.push(isBackupRunning())
      await fs.promises.writeFile(target, 'archive-bytes')
    })
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })

    expect(response.statusCode).toBe(200)
    expect(running).toEqual([true])
    expect(isBackupRunning()).toBe(false)
  })

  it('should answer 500 and leave nothing behind when the backup fails', async () => {
    vi.mocked(createBackup).mockRejectedValue(new Error('dump failed'))
    const getDirectory = spyOnDirectory()
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })

    expect(response.statusCode).toBe(500)
    expect(fs.existsSync(getDirectory())).toBe(false)
    expect(isBackupRunning()).toBe(false)
  })

  it('should hold the lock of the database while the archive is written and release it after', async () => {
    const released: boolean[] = []
    vi.mocked(createBackup).mockImplementation(async ({ target }) => {
      released.push(releaseDatabaseLock.mock.calls.length > 0)
      await fs.promises.writeFile(target, 'archive-bytes')
    })
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })

    expect(response.statusCode).toBe(200)
    expect(holdBackupLock).toHaveBeenCalledTimes(1)
    expect(released).toEqual([false])
    expect(releaseDatabaseLock).toHaveBeenCalledTimes(1)
  })

  it('should refuse a backup while a restore of the command line runs and leave nothing behind', async () => {
    vi.mocked(holdBackupLock).mockResolvedValue({
      status: 'refused',
      reason: 'restoreRunning',
    })
    const getDirectory = spyOnDirectory()
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.restoreRunning)
    expect(createBackup).not.toHaveBeenCalled()
    expect(fs.existsSync(getDirectory())).toBe(false)
    expect(isBackupRunning()).toBe(false)
  })
})
