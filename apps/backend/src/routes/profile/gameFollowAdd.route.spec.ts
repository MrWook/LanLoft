import { describe, expect, it, vi } from 'vitest'
import GameFollowsRepository from '../../db/repository/GameFollows'
import { ATTENDEE, injectAs } from '../../../tests/tournament/routeHarness'
import { configsOf } from '../../../tests/chat/chatRoutes'
import gameFollowAddRoute from './gameFollowAdd.route'

const follow = async (gameName: string) =>
  await injectAs(
    gameFollowAddRoute,
    {
      method: 'PUT',
      url: `/profile/game-follows/${encodeURIComponent(gameName)}`,
    },
    ATTENDEE,
    '/profile',
  )

describe('PUT /profile/game-follows/:gameName', () => {
  it('should need the gameFollow permission and stay out of the audit log', async () => {
    const [{ method, config }] = await configsOf(gameFollowAddRoute)

    expect(method).toBe('PUT')
    expect(config).toMatchObject({
      name: 'gameFollow',
      isPermissionNeeded: true,
      audit: false,
    })
  })

  it('follows twice without an error', async () => {
    const addMock = vi
      .spyOn(GameFollowsRepository.prototype, 'add')
      .mockResolvedValue(true)

    const first = await follow('Counter-Strike 2')
    const second = await follow('Counter-Strike 2')

    expect(first.statusCode).toBe(204)
    expect(second.statusCode).toBe(204)
    expect(addMock).toHaveBeenCalledWith(5, 'Counter-Strike 2')
  })

  it('answers 404 for an unknown game', async () => {
    vi.spyOn(GameFollowsRepository.prototype, 'add').mockResolvedValue(false)

    const response = await follow('Nope')

    expect(response.statusCode).toBe(404)
  })
})
