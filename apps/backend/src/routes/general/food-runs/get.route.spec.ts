import { describe, expect, it, vi } from 'vitest'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import PermissionsRepository from '../../../db/repository/Permissions'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, foodRun } from '../../../../tests/foodRuns/fixtures'
import getRoute from './get.route'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'

const get = (
  user = ATTENDEE as typeof ATTENDEE | null,
  url = '/tournaments/4',
) => injectAs(getRoute, { method: 'GET', url }, user)

const mockPermission = (held: boolean) =>
  vi
    .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
    .mockResolvedValue(
      held
        ? { id: 9, routeName: 'foodRunsManage', permissionGroupId: 2 }
        : null,
    )

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('GET /general/food-runs/:id', () => {
  it('should need the foodRunsList permission and check foodRunsManage', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(getRoute)).toContainEqual({
      method: 'GET',
      config: {
        name: 'foodRunsList',
        isPermissionNeeded: true,
        checkedPermissions: ['foodRunsManage'],
      },
    })
  })

  it('get reports canManage for the host only', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(false)

    const host = await get(ATTENDEE)
    const other = await get(OTHER_ATTENDEE)

    expect(host.statusCode).toBe(200)
    expect(host.json()).toEqual({ ...foodRun(), canManage: true })
    expect(other.statusCode).toBe(200)
    expect(other.json<GetFoodRunResponse>().canManage).toBe(false)
  })

  it('should report canManage for a holder of foodRunsManage', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(true)

    const response = await get(OTHER_ATTENDEE)

    expect(response.json<GetFoodRunResponse>().canManage).toBe(true)
  })

  it('should report canManage for a super user', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const findMock = mockPermission(false)

    const response = await get({ ...OTHER_ATTENDEE, isSuper: true })

    expect(response.json<GetFoodRunResponse>().canManage).toBe(true)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should report no canManage on a run whose host was deleted', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ host: null }),
    )
    mockPermission(false)

    const response = await get(ATTENDEE)

    expect(response.json<GetFoodRunResponse>().canManage).toBe(false)
  })

  it('should answer 404 for an unknown run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(null)

    const response = await get()

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric id', async () => {
    const getMock = vi.spyOn(FoodRunRepository.prototype, 'get')

    const response = await get(ATTENDEE, '/tournaments/abc')

    expect(response.statusCode).toBe(400)
    expect(getMock).not.toHaveBeenCalled()
  })
})
