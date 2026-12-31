import { describe, expect, it, vi } from 'vitest'
import type { ListGameServerPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import setupFastify from '../../../../tests/setup/setupFastify'
import listGameServersRoute from './list.route'

describe('GET /gaming/game-server/list', () => {
  it('should return game servers with info successfully', async () => {
    const mockServers = [
      {
        gameServers: {
          id: 1,
          ip: '127.0.0.1',
          port: 27015,
          customServer: false,
        },
        games: { name: 'Counter-Strike', gamedigId: 'cs' },
        gameServerInfo: {
          online: true,
          name: 'CS Server',
          map: 'de_dust2',
          maxPlayers: 32,
          players: JSON.stringify([{ name: 'Player1' }]),
          bots: JSON.stringify([]),
        },
      },
    ]

    const findAllWithInfoMock = vi
      .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
      .mockResolvedValue(mockServers as never)

    const app = await setupFastify()
    app.decorate('gameServerPoll', { isAgentOffline: false } as never)
    app.register(listGameServersRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<ListGameServerPayloadSchema>()
    expect(payload).toHaveLength(1)
    expect(payload[0].gameName).toBe('Counter-Strike')
    expect(payload[0].info.serverName).toBe('CS Server')
    expect(findAllWithInfoMock).toHaveBeenCalledTimes(1)
  })

  describe('servers and their info', () => {
    const server = (
      id: number,
      port: string,
      info: { name: string; playerCount: number; online?: boolean } | null,
    ) => ({
      gameServers: {
        id,
        gamedigId: 'cs2',
        ip: `10.0.0.${id}`,
        port,
        customServer: false,
        isSimulated: false,
      },
      games: {
        id: 1,
        name: 'Counter-Strike 2',
        gamedigId: 'cs2',
        etiId: null,
      },
      gameServerInfo: info && {
        serverId: id,
        online: info.online ?? true,
        name: info.name,
        map: 'de_dust2',
        maxPlayers: 10,
        players: JSON.stringify(
          Array.from({ length: info.playerCount }, (_, index) => ({
            name: `Player${index}`,
          })),
        ),
        bots: JSON.stringify([{ name: 'Bot' }]),
      },
    })

    const listServers = async (
      servers: ReturnType<typeof server>[],
      isAgentOffline = false,
    ) => {
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue(servers)
      const app = await setupFastify()
      app.decorate('gameServerPoll', { isAgentOffline } as never)
      app.register(listGameServersRoute, { prefix: '/list' })
      const response = await app.inject({ method: 'GET', url: '/list' })
      return response.json<ListGameServerPayloadSchema>()
    }

    it('should return the info of a polled server', async () => {
      const payload = await listServers([
        server(1, '27015', { name: 'LAN', playerCount: 2 }),
      ])

      expect(payload).toEqual([
        {
          id: 1,
          gameName: 'Counter-Strike 2',
          gamedigId: 'cs2',
          ip: '10.0.0.1',
          port: '27015',
          customServer: false,
          info: {
            online: true,
            serverName: 'LAN',
            map: 'de_dust2',
            maxPlayers: 10,
            players: [{ name: 'Player0' }, { name: 'Player1' }],
            bots: [{ name: 'Bot' }],
            socketAddress: '10.0.0.1:27015',
            agentOffline: false,
          },
        },
      ])
    })

    it('should return empty info for a server that was not polled yet', async () => {
      const payload = await listServers([server(1, '27015', null)])

      expect(payload[0].info).toEqual({
        online: null,
        serverName: null,
        map: null,
        maxPlayers: null,
        players: [],
        bots: [],
        socketAddress: '10.0.0.1:27015',
        agentOffline: false,
      })
    })

    it('should answer every server as unknown while the agent is offline', async () => {
      const payload = await listServers(
        [
          server(1, '27015', { name: 'LAN', playerCount: 2 }),
          server(2, '27016', { name: 'Down', playerCount: 0, online: false }),
        ],
        true,
      )

      expect(payload.map((entry) => entry.info.online)).toEqual([null, null])
      expect(payload.map((entry) => entry.info.agentOffline)).toEqual([
        true,
        true,
      ])
    })

    it('keeps the stored status of a simulated server while the agent is offline', async () => {
      const simulated = server(1, '27015', { name: 'Sim', playerCount: 1 })
      simulated.gameServers.isSimulated = true

      const payload = await listServers(
        [simulated, server(2, '27016', { name: 'Real', playerCount: 0 })],
        true,
      )

      expect(payload.map((entry) => [entry.id, entry.info.online])).toEqual([
        [1, true],
        [2, null],
      ])
    })

    it('should leave the state of a custom server unknown', async () => {
      const custom = server(1, '27015', null)
      custom.gameServers.customServer = true

      const payload = await listServers([custom])

      expect(payload[0].info.online).toBeNull()
    })

    it('should list reachable servers first, the fullest one on top, then the unknown ones', async () => {
      const payload = await listServers([
        server(1, '27015', null),
        server(2, '27016', { name: 'Small', playerCount: 1 }),
        server(3, '27017', null),
        server(4, '27018', { name: 'Full', playerCount: 5 }),
        server(5, '27019', { name: '', playerCount: 3 }),
        server(6, '27020', { name: '', playerCount: 0, online: false }),
        server(7, '27021', null),
      ])

      expect(payload.map((entry) => entry.id)).toEqual([4, 5, 2, 1, 3, 7, 6])
    })

    it('should only add the port to the socket address when one is set', async () => {
      const payload = await listServers([
        server(1, '27015', { name: 'With port', playerCount: 0 }),
        server(2, '', { name: 'Without port', playerCount: 0 }),
      ])

      expect(payload.map((entry) => entry.info.socketAddress)).toEqual([
        '10.0.0.1:27015',
        '10.0.0.2',
      ])
    })
  })
})
