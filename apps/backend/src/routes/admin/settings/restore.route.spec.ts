import type { FastifyInstance } from 'fastify'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerMultipart from '../../../../tests/setup/registerMultipart'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import { BackupRefusedError } from '../../../services/backup/manifest'
import {
  RestoreIncompleteError,
  restoreBackup,
} from '../../../services/backup/restoreBackup'
import { readAudit } from '../../../services/auditLog/auditContext'
import { scheduleRestart } from '../../../services/backup/restartServer'
import {
  isRestoreRunning,
  releaseRestoreLock,
  startBackup,
} from '../../../services/backup/restoreLock'
import { holdRestoreLock } from '../../../services/backup/databaseLock'
import restoreRoute from './restore.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../../services/backup/restoreBackup')
vi.mock('../../../services/backup/restartServer')
// The real lock is a user lock of the test server's MariaDB, which another spec could hold meanwhile
vi.mock('../../../services/backup/databaseLock', () => ({
  holdBackupLock: vi.fn(),
  holdRestoreLock: vi.fn(),
}))

const manifest = {
  format: 1,
  version: '1.2.0',
  createdAt: '2026-12-01T10:00:00.000Z',
}

const form = (withFile = true) => {
  const data = new FormData()
  if (withFile) {
    data.append('backup', new Blob(['archive']), 'backup.tar.gz')
  }
  return data
}

describe('POST /admin/settings/restore', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles, and the schema is module-level
  const publish = vi.fn()
  const closeAllUsers = vi.fn()
  const stopSimulation = vi.fn()
  const pause = vi.fn()
  const audits: unknown[] = []
  const configs: unknown[] = []
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    await registerMultipart(app)
    app.decorate('config', createTestConfig())
    app.decorate('liveUpdates', { publish, closeAllUsers } as never)
    app.decorate('receivedUploadPath', () => '/uploads/.incoming/abc')
    app.decorate('partySimulation', {
      suspend: async (work: (stop: () => Promise<void>) => Promise<unknown>) =>
        work(stopSimulation),
    } as never)
    app.decorate('lanServerSync', {
      pause: async (run: () => Promise<unknown>) => {
        pause()
        return run()
      },
    } as never)
    // stands in for the authentication hook
    app.addHook('onRequest', async (request) => {
      request.user = {
        userId: 7,
        username: 'alice',
        exp: new Date(),
        permissionGroupId: 1,
        isSuper: true,
      }
    })
    app.addHook('onResponse', async (request) => {
      audits.push(readAudit(request))
    })
    app.addHook('onRoute', ({ config }) => {
      configs.push(config)
    })
    app.register(restoreRoute)
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  const releaseDatabaseLock = vi.fn(async () => undefined)

  beforeEach(() => {
    vi.mocked(holdRestoreLock).mockResolvedValue({
      status: 'held',
      release: releaseDatabaseLock,
    })
  })

  afterEach(() => {
    releaseRestoreLock()
    vi.resetAllMocks()
    audits.length = 0
  })

  const restore = (data: FormData = form()) =>
    app.inject({ method: 'POST', url: '/restore', payload: data })

  it('should be audited and only for a super user', () => {
    expect(configs).toHaveLength(1)
    expect(configs[0]).toMatchObject({
      name: 'settingsRestore',
      isSuperOnly: true,
      audit: true,
    })
  })

  it('should take a backup of any size', () => {
    expect(configs[0]).toMatchObject({
      multipartOptions: { limits: { fileSize: Infinity } },
    })
  })

  it('should refuse an archive that does not fit before storing it', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/restore',
      payload: form(),
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe('storageFull')
    expect(restoreBackup).not.toHaveBeenCalled()
    expect(isRestoreRunning()).toBe(false)
  })

  it('should restore, tell the clients and restart', async () => {
    vi.mocked(restoreBackup).mockResolvedValue(manifest)

    const response = await restore()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      restoredAt: manifest.createdAt,
      version: manifest.version,
    })
    expect(restoreBackup).toHaveBeenCalledWith(
      expect.objectContaining({
        archivePath: '/uploads/.incoming/abc',
        version: 'dev',
        uploadDir: expect.any(String) as string,
      }),
    )
    expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.SERVER_RESTART])
    expect(scheduleRestart).toHaveBeenCalledOnce()
    expect(isRestoreRunning()).toBe(true)
  })

  it('closes the sockets of every user once the restore is done', async () => {
    vi.mocked(restoreBackup).mockResolvedValue(manifest)

    const response = await restore()

    expect(response.statusCode).toBe(200)
    expect(closeAllUsers).toHaveBeenCalledTimes(1)
  })

  it('closes no socket when the backup is refused', async () => {
    vi.mocked(restoreBackup).mockRejectedValue(
      new BackupRefusedError('backupInvalid'),
    )

    const response = await restore()

    expect(response.statusCode).toBe(400)
    expect(closeAllUsers).not.toHaveBeenCalled()
  })

  it('should stop the simulation and pause the lan-server sync before the restore', async () => {
    const order: string[] = []
    stopSimulation.mockImplementation(async () => {
      order.push('stop')
    })
    vi.mocked(restoreBackup).mockImplementation(async () => {
      order.push('restore')
      return manifest
    })

    await restore()

    expect(order).toEqual(['stop', 'restore'])
    expect(pause).toHaveBeenCalledOnce()
  })

  it('should audit the requester by name only', async () => {
    vi.mocked(restoreBackup).mockResolvedValue(manifest)

    await restore()

    expect(audits[0]).toMatchObject({
      isWithoutUserId: true,
      change: { requestedBy: 'alice' },
    })
  })

  it('should keep the lock, tell the clients and restart when the restore stopped halfway', async () => {
    vi.mocked(restoreBackup).mockRejectedValue(
      new RestoreIncompleteError(new Error('import failed')),
    )

    const response = await restore()

    expect(response.statusCode).toBe(500)
    expect(response.json<ErrorBody>().code).toBe('restoreIncomplete')
    expect(isRestoreRunning()).toBe(true)
    expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.SERVER_RESTART])
    expect(closeAllUsers).toHaveBeenCalledTimes(1)
    expect(scheduleRestart).toHaveBeenCalledOnce()
  })

  it.each(['backupInvalid', 'backupTooNew'] as const)(
    'should answer 400 %s and neither publish nor restart',
    async (code) => {
      vi.mocked(restoreBackup).mockRejectedValue(new BackupRefusedError(code))

      const response = await restore()

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
      expect(publish).not.toHaveBeenCalled()
      expect(scheduleRestart).not.toHaveBeenCalled()
      expect(isRestoreRunning()).toBe(false)
    },
  )

  it('should allow another try after a refusal', async () => {
    vi.mocked(restoreBackup)
      .mockRejectedValueOnce(new BackupRefusedError('backupInvalid'))
      .mockResolvedValueOnce(manifest)

    await restore()
    const response = await restore()

    expect(response.statusCode).toBe(200)
  })

  it('should answer 409 restoreRunning to a second request while one runs', async () => {
    let finish: (value: typeof manifest) => void = () => undefined
    vi.mocked(restoreBackup).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )

    const first = restore()
    await vi.waitFor(() => {
      expect(restoreBackup).toHaveBeenCalledOnce()
    })
    const second = await restore()
    finish(manifest)

    expect(second.statusCode).toBe(409)
    expect(second.json<ErrorBody>().code).toBe('restoreRunning')
    expect((await first).statusCode).toBe(200)
    expect(restoreBackup).toHaveBeenCalledOnce()
  })

  it('should answer 409 backupRunning while a backup runs and restore once it finished', async () => {
    vi.mocked(restoreBackup).mockResolvedValue(manifest)
    const finishBackup = startBackup()

    const refused = await restore()
    finishBackup?.()
    const response = await restore()

    expect(refused.statusCode).toBe(409)
    expect(refused.json<ErrorBody>().code).toBe('backupRunning')
    expect(response.statusCode).toBe(200)
    expect(restoreBackup).toHaveBeenCalledOnce()
  })

  it.each(['backupRunning', 'restoreRunning'] as const)(
    'should answer 409 %s while one of the command line runs, and allow another try',
    async (reason) => {
      vi.mocked(holdRestoreLock).mockResolvedValueOnce({
        status: 'refused',
        reason,
      })
      vi.mocked(restoreBackup).mockResolvedValue(manifest)

      const refused = await restore()
      const response = await restore()

      expect(refused.statusCode).toBe(409)
      expect(refused.json<ErrorBody>().code).toBe(reason)
      expect(response.statusCode).toBe(200)
      expect(restoreBackup).toHaveBeenCalledOnce()
    },
  )

  it('should release the lock of the database only when nothing was replaced', async () => {
    vi.mocked(restoreBackup)
      .mockRejectedValueOnce(new BackupRefusedError('backupInvalid'))
      .mockResolvedValueOnce(manifest)

    await restore()
    expect(releaseDatabaseLock).toHaveBeenCalledOnce()

    // After a restore the process ends, and its connection with the lock
    await restore()
    expect(releaseDatabaseLock).toHaveBeenCalledOnce()
  })

  it('should answer 400 backupInvalid without a file part', async () => {
    const data = new FormData()
    data.append('other', 'value')

    const response = await restore(data)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('backupInvalid')
    expect(restoreBackup).not.toHaveBeenCalled()
  })
})
