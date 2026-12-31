import { afterEach, describe, expect, it, vi } from 'vitest'
import SettingsRepository from '../../../../db/repository/Settings'
import GameServersRepository from '../../../../db/repository/GameServers'
import setupFastify from '../../../../../tests/setup/setupFastify'
import serversRoute from './servers.route'

const TOKEN = 'x'.repeat(32)

const row = (id: number, customServer: boolean, isSimulated = false) => ({
  gameServers: {
    id,
    gamedigId: 'counterstrike2',
    ip: `10.0.0.${id}`,
    port: '27015',
    customServer,
    isSimulated,
  },
  games: { id: 1, name: 'Counter-Strike 2', gamedigId: 'counterstrike2' },
  gameServerInfo: null,
})

describe('GET /gaming/game-server/agent/servers', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const setupApp = async () => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(TOKEN)
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([
      row(1, false),
      row(2, true),
      row(3, false, true),
    ] as never)
    const app = await setupFastify()
    app.register(serversRoute, { prefix: '/agent' })
    return app
  }

  it('should refuse a request without the token', async () => {
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/agent/servers' })

    expect(response.statusCode).toBe(401)
  })

  it('leaves out simulated servers', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/agent/servers',
      headers: { authorization: `Bearer ${TOKEN}` },
    })

    expect(response.json<{ id: number }[]>().map((entry) => entry.id)).toEqual([
      1,
    ])
  })

  it('should list the servers to query without the custom ones', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/agent/servers',
      headers: { authorization: `Bearer ${TOKEN}` },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      { id: 1, gamedigId: 'counterstrike2', ip: '10.0.0.1', port: '27015' },
    ])
  })
})
