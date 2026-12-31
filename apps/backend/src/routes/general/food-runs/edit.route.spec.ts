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
import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  title: 'Pizza',
  description: '',
  deadline: '2026-11-24T19:00:00.000Z',
  addedMenuItems: [{ name: 'Salami', price: 950 }],
  changedMenuItems: [{ id: 1, price: 850 }],
  removedMenuItemIds: [3],
}

const put = (
  user = ATTENDEE as typeof ATTENDEE | null,
  payload: object = body,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  injectAs(
    editRoute,
    { method: 'PUT', url: '/tournaments/4', payload },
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
describe('PUT /general/food-runs/:id', () => {
  it('should need the foodRunsHost permission, check foodRunsManage and publish the food runs topic', async () => {
    expect(await routeConfigsOf(editRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'foodRunsHost',
          isPermissionNeeded: true,
          checkedPermissions: ['foodRunsManage'],
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
        },
      },
    ])
  })

  it('should let the host change the run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const editMock = vi
      .spyOn(FoodRunRepository.prototype, 'edit')
      .mockResolvedValue([])

    const response = await put()

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledExactlyOnceWith(4, body)
  })

  it('should store the title, the description and the dish names trimmed', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const editMock = vi
      .spyOn(FoodRunRepository.prototype, 'edit')
      .mockResolvedValue([])

    const response = await put(ATTENDEE, {
      ...body,
      title: ' Pizza  ',
      description: '  ',
      addedMenuItems: [{ name: ' Salami ', price: 950 }],
      changedMenuItems: [
        { id: 1, price: 850 },
        { id: 2, name: '  Tonno' },
      ],
    })

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledExactlyOnceWith(4, {
      ...body,
      changedMenuItems: [
        { id: 1, price: 850 },
        { id: 2, name: 'Tonno' },
      ],
    })
  })

  it('should tell whoever ordered a repriced dish, but not the actor', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'edit').mockResolvedValue([7, 8])
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    const response = await put()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7, 8],
      NotificationKey.FOOD_RUN_REPRICED,
      { title: 'Pizza', foodRunId: 4 },
      ATTENDEE.userId,
    )
  })

  it('a non-host without foodRunsManage gets accessDenied on edit', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(false)
    const editMock = vi.spyOn(FoodRunRepository.prototype, 'edit')

    const response = await put(OTHER_ATTENDEE)

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('accessDenied')
    expect(editMock).not.toHaveBeenCalled()
  })

  it("a foodRunsManage holder may edit another's run", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(true)
    const editMock = vi
      .spyOn(FoodRunRepository.prototype, 'edit')
      .mockResolvedValue([])

    const response = await put(OTHER_ATTENDEE)

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledExactlyOnceWith(4, body)
  })

  it("audits a manager's edit of someone else's run as staff", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    mockPermission(true)
    vi.spyOn(FoodRunRepository.prototype, 'edit').mockResolvedValue([])
    const { audits, prepare } = captureAudits()

    await put(OTHER_ATTENDEE, body, prepare)

    expect(audits[0]).toMatchObject({ scope: 'staff', targetId: 4 })
  })

  it("adds no detail to the host's own edit", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'edit').mockResolvedValue([])
    const { audits, prepare } = captureAudits()

    await put(ATTENDEE, body, prepare)

    expect(audits[0]).toBeUndefined()
  })

  it('should answer 404 for an unknown run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(null)
    const editMock = vi.spyOn(FoodRunRepository.prototype, 'edit')

    const response = await put()

    expect(response.statusCode).toBe(404)
    expect(editMock).not.toHaveBeenCalled()
  })

  it('should answer 409 when the run is not open anymore', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'edit').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunNotOpen),
    )

    const response = await put()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('foodRunNotOpen')
  })

  it('should answer with the code of a menu item someone ordered', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'edit').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunMenuItemInUse),
    )

    const response = await put()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('foodRunMenuItemInUse')
  })

  it('should answer 409 when the menu would hold more than 50 dishes', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'edit').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunMenuFull),
    )

    const response = await put()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('foodRunMenuFull')
  })

  it('should answer 401 without a user', async () => {
    const getMock = vi.spyOn(FoodRunRepository.prototype, 'get')

    const response = await put(null)

    expect(response.statusCode).toBe(401)
    expect(getMock).not.toHaveBeenCalled()
  })
})
