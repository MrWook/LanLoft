import { describe, expect, it, vi } from 'vitest'
import {
  offlineResult,
  type GameServerQueryResult,
} from '@repo/shared/src/gameServers/queryGameServer'
import { runRound } from './runRound'

const config = {
  url: 'https://lan.example',
  token: 'secret-token',
  poll: true,
  downloads: null,
}

const servers = [
  { id: 1, gamedigId: 'counterstrike2', ip: '10.0.0.1', port: '27015' },
  { id: 2, gamedigId: 'minecraft', ip: '10.0.0.2', port: '' },
]

const onlineResult: GameServerQueryResult = {
  serverId: 1,
  online: true,
  name: 'LAN',
  map: 'de_dust2',
  maxPlayers: 10,
  players: [],
  bots: [],
}

const query = vi.fn((server: { id: number }) =>
  Promise.resolve(server.id === 1 ? onlineResult : offlineResult(server.id)),
)

const answer = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

describe('runRound', () => {
  it('reports what the servers answered', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, servers))
      .mockResolvedValueOnce(answer(204))
    const log = vi.fn()

    await runRound(config, { fetch: fetchMock, query, log })

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://lan.example/api/gaming/game-server/agent/servers',
      {
        headers: { Authorization: 'Bearer secret-token' },
        redirect: 'manual',
        signal: expect.any(AbortSignal) as AbortSignal,
      },
    )
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://lan.example/api/gaming/game-server/agent/report',
      {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Authorization': 'Bearer secret-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          results: [
            {
              ...onlineResult,
              gamedigId: 'counterstrike2',
              ip: '10.0.0.1',
              port: '27015',
            },
            {
              ...offlineResult(2),
              gamedigId: 'minecraft',
              ip: '10.0.0.2',
              port: '',
            },
          ],
        }),
        signal: expect.any(AbortSignal) as AbortSignal,
      },
    )
    expect(log).toHaveBeenCalledWith('1/2 servers answer')
  })

  it('gives up on a request after 20 seconds, so a hung LanLoft cannot stop the agent', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, servers))
      .mockResolvedValueOnce(answer(204))

    await runRound(config, { fetch: fetchMock, query, log: vi.fn() })

    expect(timeout).toHaveBeenCalledTimes(2)
    expect(timeout).toHaveBeenCalledWith(20_000)
    timeout.mockRestore()
  })

  it('logs a request that fails and does not throw', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(
        new TypeError('fetch failed', { cause: new Error('ECONNREFUSED') }),
      )
    const log = vi.fn()

    await runRound(config, { fetch: fetchMock, query, log })

    expect(log).toHaveBeenCalledWith(
      'The round failed: fetch failed (ECONNREFUSED)',
    )
  })

  it('logs a servers answer that is no JSON and does not throw', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<html>proxy error</html>'))
    const log = vi.fn()

    await runRound(config, { fetch: fetchMock, query, log })

    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('The round failed:'),
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('logs a refused token and does not throw', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(401, { message: 'agentTokenInvalid' }))
    const log = vi.fn()

    await runRound(config, { fetch: fetchMock, query, log })

    expect(log).toHaveBeenCalledWith(expect.stringContaining('token'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('logs a redirect with the URL to start the agent with instead of following it', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 308,
        headers: {
          location: 'https://lan.example/api/gaming/game-server/agent/servers',
        },
      }),
    )
    const log = vi.fn()

    await runRound(
      { ...config, url: 'http://lan.example' },
      { fetch: fetchMock, query, log },
    )

    expect(log).toHaveBeenCalledWith(
      'The LanLoft redirects to https://lan.example, start the agent with that URL',
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('resolves a relative redirect against the requested URL', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 301,
        headers: { location: '/lanloft/api/gaming/game-server/agent/servers' },
      }),
    )
    const log = vi.fn()

    await runRound(config, { fetch: fetchMock, query, log })

    expect(log).toHaveBeenCalledWith(
      'The LanLoft redirects to https://lan.example/lanloft, start the agent with that URL',
    )
  })

  it('logs a failed report and does not throw', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, servers))
      .mockResolvedValueOnce(answer(500))
    const log = vi.fn()

    await runRound(config, { fetch: fetchMock, query, log })

    expect(log).toHaveBeenCalledWith(expect.stringContaining('500'))
  })
})
