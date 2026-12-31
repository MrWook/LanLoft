import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import removeRoute from './remove.route'

const remove = async (url = '/tournaments/3') =>
  await injectAs(removeRoute, { method: 'DELETE', url })

describe('DELETE /gaming/game-search/:id', () => {
  it('should need a permission and publish the game search topic', async () => {
    expect(await routeConfigsOf(removeRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'gameSearchRemove',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
        },
      },
    ])
  })

  it('should remove the search', async () => {
    const removeMock = vi
      .spyOn(GameSearchRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should answer 404 for an unknown search', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await remove()

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(GameSearchRepository.prototype, 'remove')

    const response = await remove('/tournaments/abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
