import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import GameServersRepository from '../../../../db/repository/GameServers'
import SettingsRepository from '../../../../db/repository/Settings'
import GamedigGameServerPoll from '../../../../helper/GamedigGameServerPoll'
import LiveUpdatesService from '../../../../services/LiveUpdates'
import DownloadAgentState from '../../../../helper/DownloadAgentState'
import setupFastify from '../../../../../tests/setup/setupFastify'
import reportRoute from './report.route'

const TOKEN = 'x'.repeat(32)

const body = {
  roles: ['downloads'],
  publicUrl: 'http://192.168.0.5:8080',
  downloads: [
    {
      downloadId: 3,
      status: 'fetching',
      bytes: 10,
      name: 'a.iso',
      source: 'https://example.com/a.iso',
      checksum: null,
    },
  ],
  looseFiles: [{ name: 'extra.zip', size: 5 }],
  freeBytes: 1000,
}

describe('POST /general/downloads/agent/report', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const setupApp = async (isTouched = true) => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(TOKEN)
    const app = await setupFastify()
    const poll = new GamedigGameServerPoll(new GameServersRepository(app.db), {
      log: app.log,
    })
    const touchAgent = vi.spyOn(poll, 'touchAgent').mockResolvedValue(isTouched)
    app.decorate('gameServerPoll', poll)
    app.decorate('downloadAgent', new DownloadAgentState())
    app.decorate('liveUpdates', new LiveUpdatesService())
    const publish = vi
      .spyOn(app.liveUpdates, 'publish')
      .mockReturnValue(undefined)
    app.register(reportRoute, { prefix: '/agent' })
    return { app, touchAgent, publish }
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
    expect(
      app.downloadAgent.statusOf(3, {
        name: 'a.iso',
        url: 'https://example.com/a.iso',
        checksum: null,
      }),
    ).toEqual({
      status: 'fetching',
      bytes: 10,
    })
    expect(app.downloadAgent.looseFiles()).toEqual(body.looseFiles)
    expect(app.downloadAgent.freeBytes()).toBe(1000)
    expect(app.downloadAgent.publicUrl).toBe(body.publicUrl)
  })

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    'ftp://192.168.0.5/',
    `http://${'a'.repeat(2050)}`,
  ])('should refuse the address %s', async (publicUrl) => {
    const { app } = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/agent/report',
      headers: { authorization: `Bearer ${TOKEN}` },
      payload: { ...body, publicUrl },
    })

    expect(response.statusCode).toBe(400)
    expect(app.downloadAgent.publicUrl).toBeNull()
  })

  it('should publish the downloads when the report changed something', async () => {
    const { app, publish } = await setupApp()

    await post(app)

    expect(publish).toHaveBeenCalledExactlyOnceWith([LiveUpdateTopic.DOWNLOADS])
  })

  it('should publish nothing when the report is the one before', async () => {
    const { app, publish } = await setupApp()
    await post(app)
    publish.mockClear()

    await post(app)

    expect(publish).not.toHaveBeenCalled()
  })

  it('should publish the progress of a fetch', async () => {
    const { app, publish } = await setupApp()
    await post(app)
    publish.mockClear()

    await app.inject({
      method: 'POST',
      url: '/agent/report',
      headers: { authorization: `Bearer ${TOKEN}` },
      payload: {
        ...body,
        downloads: [{ ...body.downloads[0], bytes: 20 }],
      },
    })

    expect(publish).toHaveBeenCalledExactlyOnceWith([LiveUpdateTopic.DOWNLOADS])
  })

  it('should publish nothing for a refused report', async () => {
    const { app, publish } = await setupApp(false)

    await post(app)

    expect(publish).not.toHaveBeenCalled()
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
