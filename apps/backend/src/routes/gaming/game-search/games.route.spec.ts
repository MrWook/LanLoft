import { describe, expect, it, vi } from 'vitest'
import GamesRepository from '../../../db/repository/Games'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import gamesRoute from './games.route'

describe('GET /gaming/game-search/games', () => {
  it('should be public and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(gamesRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'gameSearchGames', isPermissionNeeded: false },
    })
  })

  it('should list the name and ETI id of every game by name', async () => {
    vi.spyOn(GamesRepository.prototype, 'findAll').mockResolvedValue([
      { name: 'Rocket League', gamedigId: 'rl', etiId: 'rocket' },
      { name: 'Age of Empires III', gamedigId: null, etiId: null },
    ])

    const response = await injectAs(
      gamesRoute,
      { method: 'GET', url: '/tournaments/games' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      { name: 'Age of Empires III', etiId: null },
      { name: 'Rocket League', etiId: 'rocket' },
    ])
  })
})
