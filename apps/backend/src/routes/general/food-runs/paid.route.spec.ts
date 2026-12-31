import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { FoodRunPayment } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import PermissionsRepository from '../../../db/repository/Permissions'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import FoodRunError from '../../../services/foodRuns/FoodRunError'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, foodRun } from '../../../../tests/foodRuns/fixtures'
import paidRoute from './paid.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const put = (
  user = ATTENDEE as typeof ATTENDEE | null,
  paid = true,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  injectAs(
    paidRoute,
    {
      method: 'PUT',
      url: '/tournaments/4/participants/7/paid',
      payload: { paid, payment: FoodRunPayment.CASH, share: 1200 },
    },
    user,
    undefined,
    prepare,
  )

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('PUT /general/food-runs/:id/participants/:userId/paid', () => {
  it('should need the foodRunsHost permission, check foodRunsManage and publish the food runs topic', async () => {
    expect(await routeConfigsOf(paidRoute)).toEqual([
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

  it.each([true, false])(
    'should let the host mark a cash share as paid: %s',
    async (paid) => {
      vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
      const setPaidMock = vi
        .spyOn(FoodRunRepository.prototype, 'setPaid')
        .mockResolvedValue()

      const response = await put(ATTENDEE, paid)

      expect(response.statusCode).toBe(200)
      expect(setPaidMock).toHaveBeenCalledExactlyOnceWith(
        4,
        7,
        { paid, payment: FoodRunPayment.CASH, share: 1200 },
        expect.any(Date),
      )
    },
  )

  it("audits a manager's change on someone else's run as staff", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })
    vi.spyOn(FoodRunRepository.prototype, 'setPaid').mockResolvedValue()
    const { audits, prepare } = captureAudits()

    await put(OTHER_ATTENDEE, true, prepare)

    expect(audits[0]).toMatchObject({ scope: 'staff', targetId: 4 })
  })

  it("adds no detail to the host's own change", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'setPaid').mockResolvedValue()
    const { audits, prepare } = captureAudits()

    await put(ATTENDEE, true, prepare)

    expect(audits[0]).toBeUndefined()
  })

  it('should refuse a user who neither hosts nor holds foodRunsManage', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const setPaidMock = vi.spyOn(FoodRunRepository.prototype, 'setPaid')

    const response = await put(OTHER_ATTENDEE)

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('accessDenied')
    expect(setPaidMock).not.toHaveBeenCalled()
  })

  it('should answer with the code of a share paid from the balance', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'setPaid').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunPaidByBalance),
    )

    const response = await put()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('foodRunPaidByBalance')
  })

  it('should answer 409 once the payment or the share changed', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'setPaid').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunShareChanged),
    )

    const response = await put()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('foodRunShareChanged')
  })

  it('should answer 404 for an unknown run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(null)
    const setPaidMock = vi.spyOn(FoodRunRepository.prototype, 'setPaid')

    const response = await put()

    expect(response.statusCode).toBe(404)
    expect(setPaidMock).not.toHaveBeenCalled()
  })
})
