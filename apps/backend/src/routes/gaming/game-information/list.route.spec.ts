import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import listGamesRoute from './list.route'

describe('GET /gaming/game-information/list', () => {
  it('should return games successfully', async () => {
    const mockGames = [
      {
        name: 'Game 1',
        slug: 'game-1',
      },
    ]

    const findAllMock = vi
      .spyOn(
        GameInformationRepository.prototype,
        'findAllWithoutContentByLanguage',
      )
      .mockResolvedValue(mockGames)

    const app = await setupFastify()
    app.register(listGamesRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list?language=en',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload).toHaveLength(1)
    expect(payload[0].name).toBe('Game 1')
    expect(findAllMock).toHaveBeenCalledWith('en')
  })
})
