import { afterEach, describe, expect, it, vi } from 'vitest'
import SettingsRepository from '../../../../db/repository/Settings'
import GameServersRepository from '../../../../db/repository/GameServers'
import setupFastify from '../../../../../tests/setup/setupFastify'
import reportRoute from './report.route'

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

const result = (serverId: number, name = 'LAN') => ({
  serverId,
  gamedigId: 'counterstrike2',
  ip: `10.0.0.${serverId}`,
  port: '27015',
  online: true,
  name,
  map: 'de_dust2',
  maxPlayers: 10,
  players: [{ name: 'Player1' }],
  bots: [],
})

describe('POST /gaming/game-server/agent/report', () => {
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
    const receiveReport = vi.fn().mockResolvedValue(true)
    const app = await setupFastify()
    app.decorate('gameServerPoll', { receiveReport } as never)
    app.register(reportRoute, { prefix: '/agent' })
    return { app, receiveReport }
  }

  const post = (
    app: Awaited<ReturnType<typeof setupApp>>['app'],
    results: unknown[],
    token = TOKEN,
  ) =>
    app.inject({
      method: 'POST',
      url: '/agent/report',
      headers: { authorization: `Bearer ${token}` },
      payload: { results },
    })

  it('should refuse a wrong token', async () => {
    const { app, receiveReport } = await setupApp()

    const response = await post(app, [result(1)], 'y'.repeat(32))

    expect(response.statusCode).toBe(401)
    expect(receiveReport).not.toHaveBeenCalled()
  })

  it('should store the results of known servers', async () => {
    const { app, receiveReport } = await setupApp()

    const response = await post(app, [result(1)])

    expect(response.statusCode).toBe(204)
    expect(receiveReport).toHaveBeenCalledWith(
      [
        {
          server: expect.objectContaining({
            gameServers: expect.objectContaining({ id: 1 }) as unknown,
          }) as unknown,
          info: {
            serverId: 1,
            online: true,
            name: 'LAN',
            map: 'de_dust2',
            maxPlayers: 10,
            players: JSON.stringify([{ name: 'Player1' }]),
            bots: '[]',
          },
        },
      ],
      TOKEN,
    )
  })

  it('should refuse a report the poll did not store, as its token was cleared or replaced meanwhile', async () => {
    const { app, receiveReport } = await setupApp()
    receiveReport.mockResolvedValue(false)

    const response = await post(app, [result(1)])

    expect(response.statusCode).toBe(401)
  })

  it('should skip a deleted and a custom server, and log them', async () => {
    const { app, receiveReport } = await setupApp()
    const info = vi.spyOn(app.log, 'info')

    await post(app, [result(1), result(2), result(99)])

    expect(info).toHaveBeenCalledWith(
      { serverIds: [2, 99] },
      'Skipped results of game servers that were deleted, made custom or moved',
    )
    const passed = receiveReport.mock.calls[0][0] as {
      info: { serverId: number }
    }[]
    expect(passed.map((entry) => entry.info.serverId)).toEqual([1])
  })

  it('skips a result for a simulated server', async () => {
    const { app, receiveReport } = await setupApp()

    await post(app, [result(3)])

    expect(receiveReport).toHaveBeenCalledWith([], TOKEN)
  })

  it.each([
    ['ip', { ip: '10.0.0.9' }],
    ['port', { port: '27016' }],
    ['game', { gamedigId: 'minecraft' }],
  ])(
    'should skip a server whose %s changed since the agent fetched its list',
    async (_field, change) => {
      const { app, receiveReport } = await setupApp()

      await post(app, [{ ...result(1), ...change }])

      expect(receiveReport).toHaveBeenCalledWith([], TOKEN)
    },
  )

  it('should store only the last result of a server listed twice', async () => {
    const { app, receiveReport } = await setupApp()

    await post(app, [result(1, 'first'), result(1, 'last')])

    const passed = receiveReport.mock.calls[0][0] as {
      info: { name: string }
    }[]
    expect(passed.map((entry) => entry.info.name)).toEqual(['last'])
  })

  it('should cut a long name and map', async () => {
    const { app, receiveReport } = await setupApp()

    await post(app, [{ ...result(1, 'n'.repeat(300)), map: 'm'.repeat(300) }])

    const [[[passed]]] = receiveReport.mock.calls as [
      [{ info: { name: string; map: string } }][],
    ]
    expect(passed.info.name).toHaveLength(191)
    expect(passed.info.map).toHaveLength(191)
  })

  it('should refuse more than 500 results', async () => {
    const { app, receiveReport } = await setupApp()

    const response = await post(
      app,
      Array.from({ length: 501 }, () => result(1)),
    )

    expect(response.statusCode).toBe(400)
    expect(receiveReport).not.toHaveBeenCalled()
  })
})
