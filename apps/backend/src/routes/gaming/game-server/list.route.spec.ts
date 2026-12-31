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
})
