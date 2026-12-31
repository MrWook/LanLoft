import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import GameSearchRepository from '../../../db/repository/GameSearch'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import GameSearchError from '../../../services/gameSearch/GameSearchError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import statusRoute from './status.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setStatus = async (
  payload: object = { status: GameSearchStatus.RUNNING },
  url = '/tournaments/3/status',
) => await injectAs(statusRoute, { method: 'PUT', url, payload })

describe('PUT /gaming/game-search/:id/status', () => {
  it('should need a permission and publish the game search topic', async () => {
    expect(await routeConfigsOf(statusRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'gameSearchUpdateStatus',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
        },
      },
    ])
  })

  it.each(Object.values(GameSearchStatus))(
    'should set the status %s for the user',
    async (status) => {
      const updateStatusMock = vi
        .spyOn(GameSearchRepository.prototype, 'updateStatus')
        .mockResolvedValue()

      const response = await setStatus({ status })

      expect(response.statusCode).toBe(200)
      expect(updateStatusMock).toHaveBeenCalledWith(
        3,
        5,
        status,
        expect.any(Date),
      )
    },
  )

  it.each([
    ErrorCodes.gameSearchNotCreator,
    ErrorCodes.gameSearchStatusInvalid,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(
        GameSearchRepository.prototype,
        'updateStatus',
      ).mockRejectedValue(new GameSearchError(code))

      const response = await setStatus()

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 404 for an unknown search', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'updateStatus').mockRejectedValue(
      new GameSearchError(ErrorCodes.notFound),
    )

    const response = await setStatus()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a user', async () => {
    const updateStatusMock = vi.spyOn(
      GameSearchRepository.prototype,
      'updateStatus',
    )

    const response = await injectAs(
      statusRoute,
      {
        method: 'PUT',
        url: '/tournaments/3/status',
        payload: { status: GameSearchStatus.DONE },
      },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(updateStatusMock).not.toHaveBeenCalled()
  })

  it.each([
    ['an unknown status', { status: 'paused' }],
    ['no status', {}],
  ])('should reject %s', async (_name, payload) => {
    const updateStatusMock = vi.spyOn(
      GameSearchRepository.prototype,
      'updateStatus',
    )

    const response = await setStatus(payload)

    expect(response.statusCode).toBe(400)
    expect(updateStatusMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateStatusMock = vi.spyOn(
      GameSearchRepository.prototype,
      'updateStatus',
    )

    const response = await setStatus(undefined, '/tournaments/abc/status')

    expect(response.statusCode).toBe(400)
    expect(updateStatusMock).not.toHaveBeenCalled()
  })
})
