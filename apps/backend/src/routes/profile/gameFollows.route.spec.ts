import { describe, expect, it, vi } from 'vitest'
import GameFollowsRepository from '../../db/repository/GameFollows'
import { ATTENDEE, injectAs } from '../../../tests/tournament/routeHarness'
import { configsOf } from '../../../tests/chat/chatRoutes'
import gameFollowsRoute from './gameFollows.route'

describe('GET /profile/game-follows', () => {
  it('should need the gameFollow permission and stay out of the audit log', async () => {
    const [{ method, config }] = await configsOf(gameFollowsRoute)

    expect(method).toBe('GET')
    expect(config).toMatchObject({
      name: 'gameFollow',
      isPermissionNeeded: true,
      audit: false,
    })
  })

  it('follows and lists a game', async () => {
    const findMock = vi
      .spyOn(GameFollowsRepository.prototype, 'findByUser')
      .mockResolvedValue(['Counter-Strike 2'])

    const response = await injectAs(
      gameFollowsRoute,
      { method: 'GET', url: '/profile/game-follows' },
      ATTENDEE,
      '/profile',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<string[]>()).toEqual(['Counter-Strike 2'])
    expect(findMock).toHaveBeenCalledWith(5)
  })
})
