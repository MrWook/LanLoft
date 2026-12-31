import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import GameSearchError from '../../../services/gameSearch/GameSearchError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import joinRoute from './join.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'

const join = async (url = '/tournaments/3/players/me') =>
  await injectAs(joinRoute, { method: 'PUT', url })

describe('PUT /gaming/game-search/:id/players/me', () => {
  it('should need a permission and publish the game search topic', async () => {
    expect(await routeConfigsOf(joinRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'gameSearchJoin',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
        },
      },
    ])
  })

  it('should add the user to the search', async () => {
    const joinMock = vi
      .spyOn(GameSearchRepository.prototype, 'join')
      .mockResolvedValue(noFeatureGroupChange())

    const response = await join()

    expect(response.statusCode).toBe(200)
    expect(joinMock).toHaveBeenCalledWith(3, 5, expect.any(Date))
  })

  it('should publish conversation.changed to the added and the removed of the search group', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    vi.spyOn(GameSearchRepository.prototype, 'join').mockResolvedValue({
      conversationId: 12,
      added: [4, 5],
      removed: [6],
      memberIds: [3, 4, 5],
    })

    const response = await injectAs(
      joinRoute,
      { method: 'PUT', url: '/tournaments/3/players/me' },
      undefined,
      undefined,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(sendToUsers).toHaveBeenCalledWith([3, 4, 5, 6], {
      kind: 'conversation.changed',
      conversationId: 12,
    })
  })

  it.each([ErrorCodes.gameSearchNotOpen, ErrorCodes.gameSearchFull])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(GameSearchRepository.prototype, 'join').mockRejectedValue(
        new GameSearchError(code),
      )

      const response = await join()

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 404 for an unknown search', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'join').mockRejectedValue(
      new GameSearchError(ErrorCodes.notFound),
    )

    const response = await join()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a user', async () => {
    const joinMock = vi.spyOn(GameSearchRepository.prototype, 'join')

    const response = await injectAs(
      joinRoute,
      { method: 'PUT', url: '/tournaments/3/players/me' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(joinMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const joinMock = vi.spyOn(GameSearchRepository.prototype, 'join')

    const response = await join('/tournaments/abc/players/me')

    expect(response.statusCode).toBe(400)
    expect(joinMock).not.toHaveBeenCalled()
  })
})
