import { describe, expect, it, vi } from 'vitest'
import GamesRepository from '../../../db/repository/Games'
import setupFastify from '../../../../tests/setup/setupFastify'
import listGamesRoute from './list.route'

describe('GET /admin/games', () => {
  it('should return all games', async () => {
    const mockGames = [
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: '730' },
      { name: 'Minecraft', gamedigId: 'minecraft', etiId: '1001' },
    ]
    const findAllMock = vi
      .spyOn(GamesRepository.prototype, 'findAll')
      .mockResolvedValue(mockGames)

    const app = await setupFastify()
    app.register(listGamesRoute, { prefix: '/admin/games' })
    const response = await app.inject({
      method: 'GET',
      url: '/admin/games',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(mockGames)
    expect(findAllMock).toHaveBeenCalledOnce()
  })

  it('should keep the missing id of a game known to only one source', async () => {
    const mockGames = [
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
      { name: 'Stardew Valley', gamedigId: null, etiId: 'stardew' },
    ]
    vi.spyOn(GamesRepository.prototype, 'findAll').mockResolvedValue(mockGames)

    const app = await setupFastify()
    app.register(listGamesRoute, { prefix: '/admin/games' })
    const response = await app.inject({
      method: 'GET',
      url: '/admin/games',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(mockGames)
  })

  it('should return an empty list when there are no games', async () => {
    vi.spyOn(GamesRepository.prototype, 'findAll').mockResolvedValue([])

    const app = await setupFastify()
    app.register(listGamesRoute, { prefix: '/admin/games' })
    const response = await app.inject({
      method: 'GET',
      url: '/admin/games',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([])
  })
})
