import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import RestaurantRepository from '../../../db/repository/Restaurants'
import injectHolding from '../../../../tests/restaurants/injectHolding'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import route from './remove.route'

describe('DELETE /admin/restaurants/:id', () => {
  it('should need restaurantsManage and publish the food runs topic', async () => {
    expect(await routeConfigsOf(route)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'restaurantsManage',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
        },
      },
    ])
  })

  it('should remove the restaurant', async () => {
    const removeMock = vi
      .spyOn(RestaurantRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await injectAs(route, {
      method: 'DELETE',
      url: '/tournaments/4',
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('should answer 404 for a restaurant that is gone', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await injectAs(route, {
      method: 'DELETE',
      url: '/tournaments/4',
    })

    expect(response.statusCode).toBe(404)
  })

  it('should refuse a host who may only save restaurants', async () => {
    const removeMock = vi.spyOn(RestaurantRepository.prototype, 'remove')

    const response = await injectHolding(
      route,
      { method: 'DELETE', url: '/restaurants/4' },
      ['foodRunsHost', 'foodRunsRestaurantSave'],
    )

    expect(response.statusCode).toBe(403)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should let a holder of restaurantsManage remove', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'remove').mockResolvedValue(true)

    const response = await injectHolding(
      route,
      { method: 'DELETE', url: '/restaurants/4' },
      ['restaurantsManage'],
    )

    expect(response.statusCode).toBe(200)
  })
})
