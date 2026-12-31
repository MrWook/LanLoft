import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import PermissionsRepository from '../../../db/repository/Permissions'
import RestaurantRepository from '../../../db/repository/Restaurants'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import RestaurantError from '../../../services/restaurants/RestaurantError'
import injectHolding from '../../../../tests/restaurants/injectHolding'
import {
  captureAudits,
  injectAs,
  routeConfigsOf,
  ATTENDEE,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, foodRun } from '../../../../tests/foodRuns/fixtures'
import route from './restaurant.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = { name: 'Pizza Roma', phone: '0123' }
const LOADED_UPDATED_AT = '2026-11-30T10:00:00.000Z'

const save = (
  method: 'POST' | 'PUT',
  user = ATTENDEE as typeof ATTENDEE | null,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  injectAs(
    route,
    {
      method,
      url: '/tournaments/4/restaurant',
      payload:
        method === 'POST' ? body : { loadedUpdatedAt: LOADED_UPDATED_AT },
    },
    user,
    undefined,
    prepare,
  )

const mockManagePermission = (held: boolean) =>
  vi
    .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
    .mockResolvedValue(
      held
        ? { id: 9, routeName: 'foodRunsManage', permissionGroupId: 2 }
        : null,
    )

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('POST and PUT /general/food-runs/:id/restaurant', () => {
  it('should need foodRunsRestaurantSave, check foodRunsManage and publish the food runs topic', async () => {
    const config = {
      name: 'foodRunsRestaurantSave',
      isPermissionNeeded: true,
      checkedPermissions: ['foodRunsManage'],
      liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
    }

    expect(await routeConfigsOf(route)).toEqual([
      { method: 'POST', config },
      { method: 'PUT', config },
    ])
  })

  it('should let the host save the run as a restaurant, with the name and the phone trimmed', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const createMock = vi
      .spyOn(RestaurantRepository.prototype, 'createFromRun')
      .mockResolvedValue(9)

    const response = await injectAs(route, {
      method: 'POST',
      url: '/tournaments/4/restaurant',
      payload: { name: ' Pizza Roma ', phone: ' 0123 ' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledExactlyOnceWith(
      4,
      body,
      expect.any(Date),
    )
  })

  it('should store a phone of only spaces as none', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const createMock = vi
      .spyOn(RestaurantRepository.prototype, 'createFromRun')
      .mockResolvedValue(9)

    await injectAs(route, {
      method: 'POST',
      url: '/tournaments/4/restaurant',
      payload: { name: 'Roma', phone: '  ' },
    })

    expect(createMock).toHaveBeenCalledExactlyOnceWith(
      4,
      { name: 'Roma', phone: null },
      expect.any(Date),
    )
  })

  it('should let the host save the run back into its restaurant', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const saveBackMock = vi
      .spyOn(RestaurantRepository.prototype, 'saveBackFromRun')
      .mockResolvedValue()

    const response = await save('PUT')

    expect(response.statusCode).toBe(200)
    expect(saveBackMock).toHaveBeenCalledExactlyOnceWith(
      4,
      LOADED_UPDATED_AT,
      expect.any(Date),
    )
  })

  it('should refuse a save back without the update time it was loaded with', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const saveBackMock = vi.spyOn(
      RestaurantRepository.prototype,
      'saveBackFromRun',
    )

    const response = await injectAs(route, {
      method: 'PUT',
      url: '/tournaments/4/restaurant',
      payload: {},
    })

    expect(response.statusCode).toBe(400)
    expect(saveBackMock).not.toHaveBeenCalled()
  })

  it.each(['POST', 'PUT'] as const)(
    'should refuse a participant who is not the host on %s',
    async (method) => {
      vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
      mockManagePermission(false)
      const createMock = vi.spyOn(
        RestaurantRepository.prototype,
        'createFromRun',
      )
      const saveBackMock = vi.spyOn(
        RestaurantRepository.prototype,
        'saveBackFromRun',
      )

      const response = await save(method, OTHER_ATTENDEE)

      expect(response.statusCode).toBe(403)
      expect(createMock).not.toHaveBeenCalled()
      expect(saveBackMock).not.toHaveBeenCalled()
    },
  )

  it("should let a foodRunsManage holder save another's run and audit it as staff", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockManagePermission(true)
    const createMock = vi
      .spyOn(RestaurantRepository.prototype, 'createFromRun')
      .mockResolvedValue(9)
    const { audits, prepare } = captureAudits()

    const response = await save('POST', OTHER_ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledOnce()
    expect(audits[0]).toMatchObject({ scope: 'staff', targetId: 4 })
  })

  it('should answer 404 for an unknown run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(null)
    const createMock = vi.spyOn(RestaurantRepository.prototype, 'createFromRun')

    const response = await save('POST')

    expect(response.statusCode).toBe(404)
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['POST', 'createFromRun', ErrorCodes.restaurantNameTaken, 409],
    ['POST', 'createFromRun', ErrorCodes.restaurantMenuEmpty, 400],
    ['POST', 'createFromRun', ErrorCodes.foodRunRestaurantLinked, 409],
    ['PUT', 'saveBackFromRun', ErrorCodes.foodRunRestaurantMissing, 400],
    ['PUT', 'saveBackFromRun', ErrorCodes.restaurantMenuEmpty, 400],
    ['PUT', 'saveBackFromRun', ErrorCodes.restaurantChanged, 409],
  ] as const)(
    'should answer %s with the code of the refusal of %s: %s',
    async (method, repositoryMethod, code, status) => {
      vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
      vi.spyOn(
        RestaurantRepository.prototype,
        repositoryMethod,
      ).mockRejectedValue(new RestaurantError(code))

      const response = await save(method)

      expect(response.statusCode).toBe(status)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should refuse a name of only spaces', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const createMock = vi.spyOn(RestaurantRepository.prototype, 'createFromRun')

    const response = await injectAs(route, {
      method: 'POST',
      url: '/tournaments/4/restaurant',
      payload: { name: '   ', phone: null },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each(['POST', 'PUT'] as const)(
    'should refuse the host whose group lacks foodRunsRestaurantSave on %s',
    async (method) => {
      vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
      const createMock = vi.spyOn(
        RestaurantRepository.prototype,
        'createFromRun',
      )
      const saveBackMock = vi.spyOn(
        RestaurantRepository.prototype,
        'saveBackFromRun',
      )

      const response = await injectHolding(
        route,
        {
          method,
          url: '/restaurants/4/restaurant',
          payload:
            method === 'POST' ? body : { loadedUpdatedAt: LOADED_UPDATED_AT },
        },
        ['foodRunsHost', 'foodRunsJoin'],
      )

      expect(response.statusCode).toBe(403)
      expect(createMock).not.toHaveBeenCalled()
      expect(saveBackMock).not.toHaveBeenCalled()
    },
  )

  it('should let the host with foodRunsRestaurantSave through the permission check', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      RestaurantRepository.prototype,
      'saveBackFromRun',
    ).mockResolvedValue()

    const response = await injectHolding(
      route,
      {
        method: 'PUT',
        url: '/restaurants/4/restaurant',
        payload: { loadedUpdatedAt: LOADED_UPDATED_AT },
      },
      ['foodRunsRestaurantSave'],
    )

    expect(response.statusCode).toBe(200)
  })
})
