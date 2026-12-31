import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import FoodRunError from '../../../services/foodRuns/FoodRunError'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import menuAddRoute from './menuAdd.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = { name: ' Salami ', price: 950 }

const post = (
  payload: object = body,
  user = ATTENDEE as typeof ATTENDEE | null,
) =>
  injectAs(
    menuAddRoute,
    { method: 'POST', url: '/tournaments/4/menu', payload },
    user,
  )

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('POST /general/food-runs/:id/menu', () => {
  it('should need the foodRunsJoin permission, check no manage permission and publish the food runs topic', async () => {
    expect(await routeConfigsOf(menuAddRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'foodRunsJoin',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
        },
      },
    ])
  })

  it('should add the dish with a trimmed name as the user who asks', async () => {
    const addMock = vi
      .spyOn(FoodRunRepository.prototype, 'addMenuItem')
      .mockResolvedValue(12)

    const response = await post()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 12 })
    expect(addMock).toHaveBeenCalledExactlyOnceWith(
      4,
      ATTENDEE.userId,
      { name: 'Salami', price: 950 },
      expect.any(Date),
    )
  })

  it.each([
    [ErrorCodes.foodRunNotOpen, 409],
    [ErrorCodes.foodRunMenuFull, 409],
    [ErrorCodes.notFound, 404],
  ])('should turn %s into %i', async (code, status) => {
    vi.spyOn(FoodRunRepository.prototype, 'addMenuItem').mockRejectedValue(
      new FoodRunError(code),
    )

    const response = await post()

    expect(response.statusCode).toBe(status)
    expect(response.json<ErrorBody>().code).toBe(code)
  })

  it('should answer 400 for a name of only spaces', async () => {
    const mock = vi.spyOn(FoodRunRepository.prototype, 'addMenuItem')

    const response = await post({ name: '   ', price: 950 })

    expect(response.statusCode).toBe(400)
    expect(mock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const addMock = vi.spyOn(FoodRunRepository.prototype, 'addMenuItem')

    const response = await post(body, null)

    expect(response.statusCode).toBe(401)
    expect(addMock).not.toHaveBeenCalled()
  })
})
