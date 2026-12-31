import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import FoodRunError from '../../../services/foodRuns/FoodRunError'
import Notifier from '../../../services/notifications/Notifier'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  title: 'Pizza',
  description: 'From the corner',
  deadline: '2026-11-24T18:00:00.000Z',
  menu: [{ name: 'Margherita', price: 800 }],
}

const post = (payload: object = body) =>
  injectAs(createRoute, { method: 'POST', url: '/tournaments', payload })

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('POST /general/food-runs', () => {
  it('should need the foodRunsHost permission and publish the food runs topic', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'foodRunsHost',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
        },
      },
    ])
  })

  it('should start a run hosted by the user who asks, without telling anyone', async () => {
    const createMock = vi
      .spyOn(FoodRunRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await post()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(createMock).toHaveBeenCalledExactlyOnceWith(
      ATTENDEE.userId,
      body,
      expect.any(Date),
    )
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should store the title, the description and the dish names trimmed', async () => {
    const createMock = vi
      .spyOn(FoodRunRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const response = await post({
      ...body,
      title: '  Pizza ',
      description: ' From the corner  ',
      menu: [{ name: '  Margherita ', price: 800 }],
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledExactlyOnceWith(
      ATTENDEE.userId,
      body,
      expect.any(Date),
    )
  })

  it('should hand the restaurant the run starts from to the repository', async () => {
    const createMock = vi
      .spyOn(FoodRunRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const response = await post({ ...body, restaurantId: 3 })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledExactlyOnceWith(
      ATTENDEE.userId,
      { ...body, restaurantId: 3 },
      expect.any(Date),
    )
  })

  it('should answer with the code of a restaurant that is gone', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'create').mockRejectedValue(
      new FoodRunError(ErrorCodes.restaurantUnknown),
    )

    const response = await post({ ...body, restaurantId: 3 })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('restaurantUnknown')
  })

  it('should answer with the code of a deadline in the past', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'create').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunDeadlinePast),
    )

    const response = await post()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('foodRunDeadlinePast')
  })

  it('should reject an empty title', async () => {
    const createMock = vi.spyOn(FoodRunRepository.prototype, 'create')

    const response = await post({ ...body, title: '' })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject a title of only spaces', async () => {
    const createMock = vi.spyOn(FoodRunRepository.prototype, 'create')

    const response = await post({ ...body, title: '   ' })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
