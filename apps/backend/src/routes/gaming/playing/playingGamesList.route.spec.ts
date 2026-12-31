import { describe, expect, it, vi } from 'vitest'
import PlayingRepository from '../../../db/repository/Playing'
import setupFastify from '../../../../tests/setup/setupFastify'
import playingGamesListRoute from './playingGamesList.route'

describe('GET /gaming/playing/games', () => {
  it('should return currently played games successfully', async () => {
    const mockPlaying = [
      {
        hash: 'hash1',
        ip: '127.0.0.1',
        player: 'Player1',
        etiGameId: 'game1',
        gameName: 'Game 1',
        gamedigId: 'g1',
      },
      {
        hash: 'hash2',
        ip: '127.0.0.1',
        player: 'Player2',
        etiGameId: 'game1',
        gameName: 'Game 1',
        gamedigId: 'g1',
      },
    ]

    const findAllWithGameInfoMock = vi
      .spyOn(PlayingRepository.prototype, 'findAllWithGameInfo')
      .mockResolvedValue(mockPlaying)

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({
      method: 'GET',
      url: '/games',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload).toHaveLength(1)
    expect(payload[0].gameName).toBe('Game 1')
    expect(payload[0].playerAmount).toBe(2)
    expect(payload[0].players).toContain('Player1')
    expect(payload[0].players).toContain('Player2')
    expect(findAllWithGameInfoMock).toHaveBeenCalledTimes(1)
  })
})
