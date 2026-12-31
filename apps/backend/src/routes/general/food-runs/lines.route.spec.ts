import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { FoodRunPayment } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import FoodRunError from '../../../services/foodRuns/FoodRunError'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import linesRoute from './lines.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  payment: FoodRunPayment.BALANCE,
  lines: [{ menuItemId: 1, quantity: 2, note: ' extra cheese ' }],
}

const put = (
  payload: object = body,
  user = ATTENDEE as typeof ATTENDEE | null,
) =>
  injectAs(
    linesRoute,
    { method: 'PUT', url: '/tournaments/4/lines', payload },
    user,
  )

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('PUT /general/food-runs/:id/lines', () => {
  it('should need the foodRunsJoin permission and publish the food runs topic', async () => {
    expect(await routeConfigsOf(linesRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'foodRunsJoin',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
        },
      },
    ])
  })

  it('should set the own lines of the user who asks with trimmed notes', async () => {
    const setMock = vi
      .spyOn(FoodRunRepository.prototype, 'setOwnLines')
      .mockResolvedValue()

    const response = await put()

    expect(response.statusCode).toBe(200)
    expect(setMock).toHaveBeenCalledExactlyOnceWith(
      4,
      ATTENDEE.userId,
      {
        payment: FoodRunPayment.BALANCE,
        lines: [{ menuItemId: 1, quantity: 2, note: 'extra cheese' }],
      },
      expect.any(Date),
    )
  })

  it('lines maps foodRunNotOpen to 409', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'setOwnLines').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunNotOpen),
    )

    const response = await put()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('foodRunNotOpen')
  })

  it('lines maps foodRunSharePaid to 409', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'setOwnLines').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunSharePaid),
    )

    const response = await put()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('foodRunSharePaid')
  })

  it('should answer 404 for an unknown run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'setOwnLines').mockRejectedValue(
      new FoodRunError(ErrorCodes.notFound),
    )

    const response = await put()

    expect(response.statusCode).toBe(404)
  })

  it('should reject a quantity of 0', async () => {
    const setMock = vi.spyOn(FoodRunRepository.prototype, 'setOwnLines')

    const response = await put({
      ...body,
      lines: [{ menuItemId: 1, quantity: 0, note: '' }],
    })

    expect(response.statusCode).toBe(400)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const setMock = vi.spyOn(FoodRunRepository.prototype, 'setOwnLines')

    const response = await put(body, null)

    expect(response.statusCode).toBe(401)
    expect(setMock).not.toHaveBeenCalled()
  })
})
