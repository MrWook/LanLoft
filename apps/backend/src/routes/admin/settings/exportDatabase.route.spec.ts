import fs from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import { dumpDatabase } from '../../../services/backup/databaseClient'
import {
  acquireRestoreLock,
  isBackupRunning,
  releaseRestoreLock,
} from '../../../services/backup/restoreLock'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { holdBackupLock } from '../../../services/backup/databaseLock'
import exportDatabaseRoute from './exportDatabase.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../../services/backup/databaseClient', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../services/backup/databaseClient')
  >()),
  dumpDatabase: vi.fn(),
}))

// The real lock is a user lock of the test server's MariaDB, which another spec could hold meanwhile
vi.mock('../../../services/backup/databaseLock', () => ({
  holdBackupLock: vi.fn(),
  holdRestoreLock: vi.fn(),
}))

// A fake dump that writes `output` to the file the route asks for
const mockDump = (output: string) => {
  vi.mocked(dumpDatabase).mockImplementation(async (_connection, filePath) => {
    await fs.promises.writeFile(filePath, output)
  })
}

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.register(exportDatabaseRoute)
  return app
}

// Captures the temporary dump directory the route creates
const spyOnDumpDirectory = () => {
  const mkdtempSpy = vi.spyOn(fs.promises, 'mkdtemp')
  return () => mkdtempSpy.mock.settledResults[0].value as string
}

const releaseDatabaseLock = vi.fn(async () => undefined)

describe('GET /admin/settings/export-database', () => {
  beforeEach(() => {
    releaseDatabaseLock.mockClear()
    vi.mocked(holdBackupLock).mockResolvedValue({
      status: 'held',
      release: releaseDatabaseLock,
    })
  })

  it('should be audited although it only reads', async () => {
    const configs: unknown[] = []
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.addHook('onRoute', ({ config }) => {
      configs.push(config)
    })
    await app.register(exportDatabaseRoute)

    // Fastify adds a HEAD route to the GET one, so there are two
    expect(configs).not.toHaveLength(0)
    for (const config of configs) {
      expect(config).toMatchObject({
        name: 'settingsExportDatabase',
        audit: true,
      })
    }
  })

  it('should send the dump and delete it afterwards', async () => {
    mockDump('CREATE TABLE `users`;')
    const getDumpDirectory = spyOnDumpDirectory()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('CREATE TABLE `users`;')
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="dump.sql"',
    )
    expect(dumpDatabase).toHaveBeenCalledWith(
      expect.objectContaining({ user: 'test', database: 'test' }),
      expect.stringMatching(/dump\.sql$/),
    )
    await vi.waitFor(() => {
      expect(fs.existsSync(getDumpDirectory())).toBe(false)
    })
  })

  it('should answer with a generic error and delete the dump when the dump fails', async () => {
    vi.mocked(dumpDatabase).mockRejectedValue(
      new Error('Access denied for user'),
    )
    const getDumpDirectory = spyOnDumpDirectory()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })

    expect(response.statusCode).toBe(500)
    expect(response.body).not.toContain('Access denied')
    expect(fs.existsSync(getDumpDirectory())).toBe(false)
    expect(isBackupRunning()).toBe(false)
  })

  it('should refuse the export while a restore runs and leave nothing behind', async () => {
    vi.mocked(dumpDatabase).mockReset()
    acquireRestoreLock()
    const getDumpDirectory = spyOnDumpDirectory()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })
    releaseRestoreLock()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.restoreRunning)
    expect(dumpDatabase).not.toHaveBeenCalled()
    expect(fs.existsSync(getDumpDirectory())).toBe(false)
  })

  it('should count as a running backup while the dump is written', async () => {
    const running: boolean[] = []
    vi.mocked(dumpDatabase).mockImplementation(
      async (_connection, filePath) => {
        running.push(isBackupRunning())
        await fs.promises.writeFile(filePath, 'dump')
      },
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/export-database',
    })

    expect(response.statusCode).toBe(200)
    expect(running).toEqual([true])
    expect(isBackupRunning()).toBe(false)
  })

  it('should refuse the export while a restore of the command line runs and release the lock after a dump', async () => {
    vi.mocked(holdBackupLock).mockResolvedValueOnce({
      status: 'refused',
      reason: 'restoreRunning',
    })
    vi.mocked(dumpDatabase).mockReset()
    const app = await setupApp()

    const refused = await app.inject({
      method: 'GET',
      url: '/export-database',
    })
    expect(refused.statusCode).toBe(409)
    expect(refused.json<ErrorBody>().code).toBe(ErrorCodes.restoreRunning)
    expect(dumpDatabase).not.toHaveBeenCalled()

    mockDump('dump')
    const sent = await app.inject({ method: 'GET', url: '/export-database' })
    expect(sent.statusCode).toBe(200)
    expect(releaseDatabaseLock).toHaveBeenCalledTimes(1)
    expect(isBackupRunning()).toBe(false)
  })
})
