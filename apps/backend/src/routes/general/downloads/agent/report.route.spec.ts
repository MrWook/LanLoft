import { afterEach, describe, expect, it, vi } from 'vitest'
import SettingsRepository from '../../../../db/repository/Settings'
import DownloadAgentState from '../../../../helper/DownloadAgentState'
import setupFastify from '../../../../../tests/setup/setupFastify'
import reportRoute from './report.route'

const TOKEN = 'x'.repeat(32)

const body = {
  roles: ['downloads'],
  publicUrl: 'http://192.168.0.5:8080',
  downloads: [{ downloadId: 3, status: 'fetching', bytes: 10 }],
  looseFiles: [{ name: 'extra.zip', size: 5 }],
  freeBytes: 1000,
}

describe('POST /general/downloads/agent/report', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const setupApp = async (isTouched = true) => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(TOKEN)
    const touchAgent = vi.fn().mockResolvedValue(isTouched)
    const app = await setupFastify()
    app.decorate('gameServerPoll', { touchAgent } as never)
    app.decorate('downloadAgent', new DownloadAgentState())
    app.register(reportRoute, { prefix: '/agent' })
    return { app, touchAgent }
  }

  const post = (
    app: Awaited<ReturnType<typeof setupApp>>['app'],
    token = TOKEN,
  ) =>
    app.inject({
      method: 'POST',
      url: '/agent/report',
      headers: { authorization: `Bearer ${token}` },
      payload: body,
    })

  it('should store the report in memory', async () => {
    const { app } = await setupApp()

    const response = await post(app)

    expect(response.statusCode).toBe(204)
    expect(app.downloadAgent.statusOf(3)).toEqual({
      status: 'fetching',
      bytes: 10,
    })
    expect(app.downloadAgent.looseFiles()).toEqual(body.looseFiles)
    expect(app.downloadAgent.freeBytes()).toBe(1000)
    expect(app.downloadAgent.publicUrl).toBe(body.publicUrl)
  })

  it('should count a downloads report as the heartbeat', async () => {
    const { app, touchAgent } = await setupApp()

    await post(app)

    expect(touchAgent).toHaveBeenCalledWith(TOKEN)
  })

  it('should refuse a wrong token and keep nothing', async () => {
    const { app, touchAgent } = await setupApp()

    const response = await post(app, 'y'.repeat(32))

    expect(response.statusCode).toBe(401)
    expect(touchAgent).not.toHaveBeenCalled()
    expect(app.downloadAgent.freeBytes()).toBeNull()
  })

  it('should refuse a token replaced meanwhile', async () => {
    const { app } = await setupApp(false)

    const response = await post(app)

    expect(response.statusCode).toBe(401)
    expect(app.downloadAgent.freeBytes()).toBeNull()
  })
})
