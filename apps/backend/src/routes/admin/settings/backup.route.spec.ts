import fs from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import { createBackup } from '../../../services/backup/createBackup'
import backupRoute from './backup.route'

vi.mock('../../../services/backup/createBackup')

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

describe('GET /admin/settings/backup', () => {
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

  it('should answer 500 and leave nothing behind when the backup fails', async () => {
    vi.mocked(createBackup).mockRejectedValue(new Error('dump failed'))
    const getDirectory = spyOnDirectory()
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/backup' })

    expect(response.statusCode).toBe(500)
    expect(fs.existsSync(getDirectory())).toBe(false)
  })
})
