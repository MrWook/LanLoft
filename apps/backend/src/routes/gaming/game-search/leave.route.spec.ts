import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import GameSearchError from '../../../services/gameSearch/GameSearchError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import leaveRoute from './leave.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'

const leave = async (url = '/tournaments/3/players/me') =>
  await injectAs(leaveRoute, { method: 'DELETE', url })

describe('DELETE /gaming/game-search/:id/players/me', () => {
  it('should need the permission of joining and publish the game search topic', async () => {
    expect(await routeConfigsOf(leaveRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'gameSearchJoin',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
        },
      },
    ])
  })

  it('should remove the user from the search', async () => {
    const leaveMock = vi
      .spyOn(GameSearchRepository.prototype, 'leave')
      .mockResolvedValue(noFeatureGroupChange())

    const response = await leave()

    expect(response.statusCode).toBe(200)
    expect(leaveMock).toHaveBeenCalledWith(3, 5)
  })

  it('should publish conversation.changed to the added and the removed of the search group', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    vi.spyOn(GameSearchRepository.prototype, 'leave').mockResolvedValue({
      conversationId: 12,
      added: [],
      removed: [6],
      memberIds: [3],
    })

    const response = await injectAs(
      leaveRoute,
      { method: 'DELETE', url: '/tournaments/3/players/me' },
      undefined,
      undefined,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(sendToUsers).toHaveBeenCalledWith([3, 6], {
      kind: 'conversation.changed',
      conversationId: 12,
    })
  })

  it('should answer with the code of the creator who cannot leave', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'leave').mockRejectedValue(
      new GameSearchError(ErrorCodes.gameSearchCreatorCannotLeave),
    )

    const response = await leave()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameSearchCreatorCannotLeave')
  })

  it('should answer 404 for an unknown search', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'leave').mockRejectedValue(
      new GameSearchError(ErrorCodes.notFound),
    )

    const response = await leave()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a user', async () => {
    const leaveMock = vi.spyOn(GameSearchRepository.prototype, 'leave')

    const response = await injectAs(
      leaveRoute,
      { method: 'DELETE', url: '/tournaments/3/players/me' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(leaveMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const leaveMock = vi.spyOn(GameSearchRepository.prototype, 'leave')

    const response = await leave('/tournaments/abc/players/me')

    expect(response.statusCode).toBe(400)
    expect(leaveMock).not.toHaveBeenCalled()
  })
})
