import { describe, expect, it, vi } from 'vitest'
import GameFollowsRepository from '../../db/repository/GameFollows'
import { ATTENDEE, injectAs } from '../../../tests/tournament/routeHarness'
import { configsOf } from '../../../tests/chat/chatRoutes'
import gameFollowRemoveRoute from './gameFollowRemove.route'

describe('DELETE /profile/game-follows/:gameName', () => {
  it('should need the gameFollow permission and stay out of the audit log', async () => {
    const [{ method, config }] = await configsOf(gameFollowRemoveRoute)

    expect(method).toBe('DELETE')
    expect(config).toMatchObject({
      name: 'gameFollow',
      isPermissionNeeded: true,
      audit: false,
    })
  })

  it('unfollows', async () => {
    const removeMock = vi
      .spyOn(GameFollowsRepository.prototype, 'remove')
      .mockResolvedValue()

    const response = await injectAs(
      gameFollowRemoveRoute,
      { method: 'DELETE', url: '/profile/game-follows/Counter-Strike%202' },
      ATTENDEE,
      '/profile',
    )

    expect(response.statusCode).toBe(204)
    expect(removeMock).toHaveBeenCalledWith(5, 'Counter-Strike 2')
  })
})
