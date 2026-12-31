import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import PermissionsRepository from '../../../db/repository/Permissions'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import FoodRunError from '../../../services/foodRuns/FoodRunError'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, foodRun } from '../../../../tests/foodRuns/fixtures'
import route from './menuEdit.route'

const body = { name: ' Salami ', price: 950 }

const call = (
  user = ATTENDEE as typeof ATTENDEE | null,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  injectAs(
    route,
    { method: 'PUT', url: '/tournaments/4/menu/1', payload: body },
    user,
    undefined,
    prepare,
  )

const mockPermission = (held: boolean) =>
  vi
    .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
    .mockResolvedValue(
      held
        ? { id: 9, routeName: 'foodRunsManage', permissionGroupId: 2 }
        : null,
    )

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('PUT /general/food-runs/:id/menu/:itemId', () => {
  it('should need the foodRunsJoin permission, check foodRunsManage and publish the food runs topic', async () => {
    expect(await routeConfigsOf(route)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'foodRunsJoin',
          isPermissionNeeded: true,
          checkedPermissions: ['foodRunsManage'],
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
        },
      },
    ])
  })

  it('should pass the actor and, for the host, no manager audit', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const mock = vi
      .spyOn(FoodRunRepository.prototype, 'changeMenuItem')
      .mockResolvedValue({ isOwn: true, repricedUserIds: [] })
    const { audits, prepare } = captureAudits()

    const response = await call(ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(mock).toHaveBeenCalledExactlyOnceWith(
      4,
      1,
      { userId: ATTENDEE.userId, isManager: true },
      { name: 'Salami', price: 950 },
      expect.any(Date),
    )
    expect(audits[0]).toBeUndefined()
  })

  it("should not audit the host who acts on someone else's dish as staff", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'changeMenuItem').mockResolvedValue({
      isOwn: false,
      repricedUserIds: [],
    })
    const { audits, prepare } = captureAudits()

    const response = await call(ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]).toBeUndefined()
  })

  it('should pass a manager who is not the host as such and audit it as staff', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(true)
    const mock = vi
      .spyOn(FoodRunRepository.prototype, 'changeMenuItem')
      .mockResolvedValue({ isOwn: false, repricedUserIds: [] })
    const { audits, prepare } = captureAudits()

    await call(OTHER_ATTENDEE, prepare)

    expect(mock).toHaveBeenCalledExactlyOnceWith(
      4,
      1,
      { userId: OTHER_ATTENDEE.userId, isManager: true },
      { name: 'Salami', price: 950 },
      expect.any(Date),
    )
    expect(audits[0]).toMatchObject({ scope: 'staff', targetId: 4 })
  })

  it('should not audit a participant who changes their own dish', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(false)
    vi.spyOn(FoodRunRepository.prototype, 'changeMenuItem').mockResolvedValue({
      isOwn: true,
      repricedUserIds: [],
    })
    const { audits, prepare } = captureAudits()

    const response = await call(OTHER_ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]).toBeUndefined()
  })

  it.each([
    [ErrorCodes.accessDenied, 403],
    [ErrorCodes.foodRunNotOpen, 409],
    [ErrorCodes.foodRunMenuItemUnknown, 400],
    [ErrorCodes.foodRunMenuItemInUse, 400],
  ])('should turn %s into %i', async (code, status) => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(false)
    vi.spyOn(FoodRunRepository.prototype, 'changeMenuItem').mockRejectedValue(
      new FoodRunError(code),
    )

    const response = await call(OTHER_ATTENDEE)

    expect(response.statusCode).toBe(status)
    expect(response.json().code).toBe(code)
  })

  it('should answer 404 for an unknown run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(null)
    const mock = vi.spyOn(FoodRunRepository.prototype, 'changeMenuItem')

    const response = await call()

    expect(response.statusCode).toBe(404)
    expect(mock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const getMock = vi.spyOn(FoodRunRepository.prototype, 'get')

    const response = await call(null)

    expect(response.statusCode).toBe(401)
    expect(getMock).not.toHaveBeenCalled()
  })

  it('should tell whoever ordered the repriced dish, but not the actor', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'changeMenuItem').mockResolvedValue({
      isOwn: true,
      repricedUserIds: [7, 8],
    })
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    await call()

    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7, 8],
      NotificationKey.FOOD_RUN_REPRICED,
      { title: 'Pizza' },
      ATTENDEE.userId,
    )
  })
})
