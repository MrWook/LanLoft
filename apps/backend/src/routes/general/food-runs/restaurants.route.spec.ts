import { describe, expect, it, vi } from 'vitest'
import RestaurantRepository from '../../../db/repository/Restaurants'
import injectHolding from '../../../../tests/restaurants/injectHolding'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import route from './restaurants.route'

const restaurant = {
  id: 3,
  name: 'Pizza Roma',
  phone: '0123',
  updatedAt: '2026-11-30T10:00:00.000Z',
  menu: [{ id: 8, name: 'Salami', price: 950 }],
}

const list = (heldPermissions: string[]) =>
  injectHolding(
    route,
    { method: 'GET', url: '/restaurants/restaurants' },
    heldPermissions,
  )

describe('GET /general/food-runs/restaurants', () => {
  it('should need foodRunsHost, which restaurantsManage also grants', async () => {
    expect(await routeConfigsOf(route)).toContainEqual({
      method: 'GET',
      config: {
        name: 'foodRunsHost',
        isPermissionNeeded: true,
        alsoGrantedBy: ['restaurantsManage'],
      },
    })
  })

  it('should list the restaurants', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'list').mockResolvedValue([
      restaurant,
    ])

    const response = await injectAs(route, {
      method: 'GET',
      url: '/tournaments/restaurants',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([restaurant])
  })

  it('should let a holder of foodRunsHost list', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'list').mockResolvedValue([
      restaurant,
    ])

    const response = await list(['foodRunsHost'])

    expect(response.statusCode).toBe(200)
  })

  it('should let a holder of restaurantsManage alone list', async () => {
    vi.spyOn(RestaurantRepository.prototype, 'list').mockResolvedValue([
      restaurant,
    ])

    const response = await list(['restaurantsManage'])

    expect(response.statusCode).toBe(200)
  })

  it('should refuse a user who holds neither', async () => {
    const listMock = vi.spyOn(RestaurantRepository.prototype, 'list')

    const response = await list(['foodRunsJoin'])

    expect(response.statusCode).toBe(403)
    expect(listMock).not.toHaveBeenCalled()
  })
})
