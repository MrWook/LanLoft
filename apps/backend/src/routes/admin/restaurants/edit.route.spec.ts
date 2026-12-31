import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import RestaurantRepository from '../../../db/repository/Restaurants'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import RestaurantError from '../../../services/restaurants/RestaurantError'
import injectHolding from '../../../../tests/restaurants/injectHolding'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import route from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  name: 'Pizza Roma',
  phone: '0123',
  menu: [{ name: 'Salami', price: 950 }],
  loadedUpdatedAt: '2026-11-30T10:00:00.000Z',
}

const edit = (payload: unknown = body, url = '/tournaments/4') =>
  injectAs(route, { method: 'PUT', url, payload: payload as object })

describe('PUT /admin/restaurants/:id', () => {
  it('should need restaurantsManage and publish the food runs topic', async () => {
    expect(await routeConfigsOf(route)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'restaurantsManage',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
        },
      },
    ])
  })

  it('should replace the restaurant with the trimmed values', async () => {
    const replaceMock = vi
      .spyOn(RestaurantRepository.prototype, 'replace')
      .mockResolvedValue(true)

    const response = await edit({
      name: '  Pizza Roma ',
      phone: ' 0123 ',
      menu: [{ name: ' Salami ', price: 950 }],
      loadedUpdatedAt: body.loadedUpdatedAt,
    })

    expect(response.statusCode).toBe(200)
    expect(replaceMock).toHaveBeenCalledExactlyOnceWith(
      4,
      body,
      expect.any(Date),
    )
  })

  it('should store a phone of only spaces as none', async () => {
    const replaceMock = vi
      .spyOn(RestaurantRepository.prototype, 'replace')
      .mockResolvedValue(true)

    await edit({ ...body, phone: '  ' })

    expect(replaceMock).toHaveBeenCalledExactlyOnceWith(
      4,
      { ...body, phone: null },
      expect.any(Date),
    )
  })

  it('should answer 404 for a restaurant that is gone', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'replace').mockResolvedValue(false)

    const response = await edit()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 409 for a name another restaurant has', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'replace').mockRejectedValue(
      new RestaurantError(ErrorCodes.restaurantNameTaken),
    )

    const response = await edit()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.restaurantNameTaken)
  })

  it('should answer 409 for a restaurant that changed since it was loaded', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'replace').mockRejectedValue(
      new RestaurantError(ErrorCodes.restaurantChanged),
    )

    const response = await edit()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.restaurantChanged)
  })

  it('should refuse an edit without the update time it was loaded with', async () => {
    const replaceMock = vi.spyOn(RestaurantRepository.prototype, 'replace')
    const withoutLoaded = { ...body, loadedUpdatedAt: undefined }

    const response = await edit(withoutLoaded)

    expect(response.statusCode).toBe(400)
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('should refuse a menu above the limit', async () => {
    const replaceMock = vi.spyOn(RestaurantRepository.prototype, 'replace')

    const response = await edit({
      ...body,
      menu: Array.from({ length: 51 }, (_, index) => ({
        name: `Dish ${index}`,
        price: 100,
      })),
    })

    expect(response.statusCode).toBe(400)
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('should refuse an empty menu', async () => {
    const replaceMock = vi.spyOn(RestaurantRepository.prototype, 'replace')

    const response = await edit({ ...body, menu: [] })

    expect(response.statusCode).toBe(400)
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('should refuse a host who may only save restaurants', async () => {
    const replaceMock = vi.spyOn(RestaurantRepository.prototype, 'replace')

    const response = await injectHolding(
      route,
      { method: 'PUT', url: '/restaurants/4', payload: body },
      ['foodRunsHost', 'foodRunsRestaurantSave'],
    )

    expect(response.statusCode).toBe(403)
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('should let a holder of restaurantsManage edit', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'replace').mockResolvedValue(true)

    const response = await injectHolding(
      route,
      { method: 'PUT', url: '/restaurants/4', payload: body },
      ['restaurantsManage'],
    )

    expect(response.statusCode).toBe(200)
  })
})
