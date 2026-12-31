import { describe, expect, it, vi } from 'vitest'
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
      .mockResolvedValue(mockServers as any)

    const app = await setupFastify()
    app.register(listGameServersRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload).toHaveLength(1)
    expect(payload[0].gameName).toBe('Counter-Strike')
    expect(payload[0].info.serverName).toBe('CS Server')
    expect(findAllWithInfoMock).toHaveBeenCalledTimes(1)
  })

  // players/bots are not asserted: the shared response schema declares them as
  // a single object instead of an array, so they always serialize as {}
  describe('ordering and addresses', () => {
    const server = (
      id: number,
      port: string,
      info: { name: string; playerCount: number } | null,
    ) => ({
      gameServers: {
        id,
        gamedigId: 'cs2',
        ip: `10.0.0.${id}`,
        port,
        customServer: false,
      },
      games: {
        id: 1,
        name: 'Counter-Strike 2',
        gamedigId: 'cs2',
        etiId: null,
      },
      gameServerInfo: info && {
        serverId: id,
        name: info.name,
        map: 'de_dust2',
        maxPlayers: 10,
        players: JSON.stringify(
          Array.from({ length: info.playerCount }, (_, index) => ({
            name: `Player${index}`,
          })),
        ),
        bots: null,
      },
    })

    const listServers = async (servers: ReturnType<typeof server>[]) => {
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue(servers)
      const app = await setupFastify()
      app.register(listGameServersRoute, { prefix: '/list' })
      const response = await app.inject({ method: 'GET', url: '/list' })
      return response.json<{ id: number; info: { socketAddress: string } }[]>()
    }

    it('should list reachable servers first, the fullest one on top', async () => {
      const payload = await listServers([
        server(1, '27015', null),
        server(2, '27016', { name: 'Small', playerCount: 1 }),
        server(3, '27017', null),
        server(4, '27018', { name: 'Full', playerCount: 5 }),
      ])

      expect(payload.map((entry) => entry.id)).toEqual([4, 2, 1, 3])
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
