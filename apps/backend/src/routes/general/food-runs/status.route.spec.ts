import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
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
import statusRoute from './status.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setStatus = (
  status: string,
  user = ATTENDEE as typeof ATTENDEE | null,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  injectAs(
    statusRoute,
    { method: 'PUT', url: '/tournaments/4/status', payload: { status } },
    user,
    undefined,
    prepare,
  )

const booking = { userId: 7, amount: -1600, balance: { from: 2000, to: 400 } }

// What the cancel answers when it leaves nothing to settle by hand
const canceledRun = (
  overrides: Partial<Awaited<ReturnType<FoodRunRepository['cancel']>>> = {},
): Awaited<ReturnType<FoodRunRepository['cancel']>> => ({
  participantIds: [ATTENDEE.userId, 7],
  bookings: [],
  cashToHandBack: [],
  hostBalance: null,
  skipped: { refunds: 0, credit: 0 },
  ...overrides,
})

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('PUT /general/food-runs/:id/status', () => {
  it('should need the foodRunsHost permission, check foodRunsManage and publish the food runs and orders topics', async () => {
    expect(await routeConfigsOf(statusRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'foodRunsHost',
          isPermissionNeeded: true,
          checkedPermissions: ['foodRunsManage'],
          liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS, LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('status ordered sends and notifies the cash payers', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    const sendMock = vi
      .spyOn(FoodRunRepository.prototype, 'send')
      .mockResolvedValue({
        cash: [7],
        participantIds: [ATTENDEE.userId, 7],
        bookings: [booking],
      })
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await setStatus(FoodRunStatus.ORDERED)

    expect(response.statusCode).toBe(200)
    expect(sendMock).toHaveBeenCalledExactlyOnceWith(
      4,
      ATTENDEE.userId,
      expect.any(Date),
    )
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.FOOD_RUN_PAY_CASH,
      { title: 'Pizza', foodRunId: 4 },
      ATTENDEE.userId,
    )
  })

  it('audits the send with the status and every booking', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'send').mockResolvedValue({
      cash: [8],
      participantIds: [ATTENDEE.userId, 7, 8],
      bookings: [booking],
    })
    vi.spyOn(Notifier.prototype, 'notify')
    const { audits, prepare } = captureAudits()

    const response = await setStatus(FoodRunStatus.ORDERED, ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]?.change).toEqual({
      status: { from: FoodRunStatus.OPEN, to: FoodRunStatus.ORDERED },
      bookings: [booking],
      cash: [8],
    })
  })

  it('audits the cancel with its refunds', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ status: FoodRunStatus.ORDERED }),
    )
    const refund = { ...booking, amount: 1600 }
    vi.spyOn(FoodRunRepository.prototype, 'cancel').mockResolvedValue(
      canceledRun({
        bookings: [refund],
        hostBalance: { userId: ATTENDEE.userId, from: 3000, to: 1400 },
      }),
    )
    vi.spyOn(Notifier.prototype, 'notify')
    const { audits, prepare } = captureAudits()

    const response = await setStatus(FoodRunStatus.CANCELED, ATTENDEE, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]?.change).toEqual({
      status: { from: FoodRunStatus.ORDERED, to: FoodRunStatus.CANCELED },
      bookings: [refund],
      hostBalance: { from: 3000, to: 1400 },
    })
  })

  it('status delivered notifies all participants except the actor', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ status: FoodRunStatus.ORDERED }),
    )
    const setStatusMock = vi
      .spyOn(FoodRunRepository.prototype, 'setStatus')
      .mockResolvedValue()
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await setStatus(FoodRunStatus.DELIVERED)

    expect(response.statusCode).toBe(200)
    expect(setStatusMock).toHaveBeenCalledExactlyOnceWith(
      4,
      FoodRunStatus.DELIVERED,
      expect.any(Date),
    )
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [ATTENDEE.userId, 7],
      NotificationKey.FOOD_RUN_ARRIVED,
      { title: 'Pizza', foodRunId: 4 },
      ATTENDEE.userId,
    )
  })

  it('status canceled refunds and notifies the participants except the actor', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ status: FoodRunStatus.ORDERED }),
    )
    const cancelMock = vi
      .spyOn(FoodRunRepository.prototype, 'cancel')
      .mockResolvedValue(
        canceledRun({ bookings: [{ ...booking, amount: 1600 }] }),
      )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await setStatus(FoodRunStatus.CANCELED)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ cashToHandBack: [], hostTopUp: 0 })
    expect(cancelMock).toHaveBeenCalledExactlyOnceWith(
      4,
      ATTENDEE.userId,
      expect.any(Date),
    )
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [ATTENDEE.userId, 7],
      NotificationKey.FOOD_RUN_CANCELED,
      { title: 'Pizza', foodRunId: 4 },
      ATTENDEE.userId,
    )
  })

  // The plan puts the host's own lines into cash, but the host collects that money and is never asked to pay it.
  it('status ordered by a holder of foodRunsManage does not ask the host to pay cash', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })
    vi.spyOn(FoodRunRepository.prototype, 'send').mockResolvedValue({
      cash: [ATTENDEE.userId, 7],
      participantIds: [ATTENDEE.userId, 7],
      bookings: [],
    })
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await setStatus(FoodRunStatus.ORDERED, OTHER_ATTENDEE)

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.FOOD_RUN_PAY_CASH,
      { title: 'Pizza', foodRunId: 4 },
      OTHER_ATTENDEE.userId,
    )
  })

  // The cancel takes the host's credit back, so a host who did not cancel is told as well, even without own lines.
  it('status canceled by a holder of foodRunsManage notifies the host too', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ status: FoodRunStatus.ORDERED }),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })
    vi.spyOn(FoodRunRepository.prototype, 'cancel').mockResolvedValue(
      canceledRun({ participantIds: [7] }),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await setStatus(FoodRunStatus.CANCELED, OTHER_ATTENDEE)

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7, ATTENDEE.userId],
      NotificationKey.FOOD_RUN_CANCELED,
      { title: 'Pizza', foodRunId: 4 },
      OTHER_ATTENDEE.userId,
    )
  })

  // The cancel books nothing for the cash marked paid, so whoever canceled, the payers and the host learn who gets what.
  it('status canceled names the cash to hand back and the top up of the host', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ status: FoodRunStatus.ORDERED }),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })
    const cashToHandBack = [
      { userId: 7, displayName: 'user3', amount: 1550 },
      { userId: 8, displayName: 'Dora', amount: 900 },
    ]
    const credit = {
      userId: ATTENDEE.userId,
      amount: -3000,
      balance: { from: 1000, to: -2000 },
    }
    vi.spyOn(FoodRunRepository.prototype, 'cancel').mockResolvedValue(
      canceledRun({
        participantIds: [ATTENDEE.userId, 7, 8, 9],
        bookings: [credit],
        cashToHandBack,
        hostBalance: { userId: ATTENDEE.userId, from: 1000, to: -2000 },
      }),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')
    const { audits, prepare } = captureAudits()

    const response = await setStatus(
      FoodRunStatus.CANCELED,
      OTHER_ATTENDEE,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ cashToHandBack, hostTopUp: 2000 })
    expect(audits[0]?.change).toEqual({
      status: { from: FoodRunStatus.ORDERED, to: FoodRunStatus.CANCELED },
      bookings: [credit],
      cashToHandBack,
      hostBalance: { from: 1000, to: -2000 },
    })
    expect(notifyMock.mock.calls).toEqual([
      [
        [7],
        NotificationKey.FOOD_RUN_CANCELED_CASH_BACK,
        { title: 'Pizza', foodRunId: 4, host: 'user1', amount: 1550 },
        OTHER_ATTENDEE.userId,
      ],
      [
        [8],
        NotificationKey.FOOD_RUN_CANCELED_CASH_BACK,
        { title: 'Pizza', foodRunId: 4, host: 'user1', amount: 900 },
        OTHER_ATTENDEE.userId,
      ],
      [
        [ATTENDEE.userId],
        NotificationKey.FOOD_RUN_CANCELED_HAND_BACK,
        { title: 'Pizza', foodRunId: 4, amount: 2450 },
        OTHER_ATTENDEE.userId,
      ],
      [
        [ATTENDEE.userId],
        NotificationKey.FOOD_RUN_CANCELED_TOP_UP,
        { title: 'Pizza', foodRunId: 4, amount: 2000, balance: -2000 },
        OTHER_ATTENDEE.userId,
      ],
      [
        [9],
        NotificationKey.FOOD_RUN_CANCELED,
        { title: 'Pizza', foodRunId: 4 },
        OTHER_ATTENDEE.userId,
      ],
    ])
  })

  it('status canceled without a host sends the cash payers to the orga and warns of the skipped money', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ status: FoodRunStatus.ORDERED, host: null }),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })
    vi.spyOn(FoodRunRepository.prototype, 'cancel').mockResolvedValue(
      canceledRun({
        participantIds: [7],
        cashToHandBack: [{ userId: 7, displayName: 'user3', amount: 1550 }],
        skipped: { refunds: 600, credit: 3000 },
      }),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')
    const warns: unknown[] = []

    const response = await setStatus(
      FoodRunStatus.CANCELED,
      OTHER_ATTENDEE,
      (app) => {
        vi.spyOn(app.log, 'warn').mockImplementation((...args: unknown[]) => {
          warns.push(args[0])
        })
      },
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      cashToHandBack: [{ userId: 7, displayName: 'user3', amount: 1550 }],
      hostTopUp: 0,
    })
    expect(warns).toEqual([{ foodRunId: 4, refunds: 600, credit: 3000 }])
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.FOOD_RUN_CANCELED_CASH_BACK_NO_HOST,
      { title: 'Pizza', foodRunId: 4, amount: 1550 },
      OTHER_ATTENDEE.userId,
    )
  })

  it("audits a manager's change of someone else's run as staff", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })
    vi.spyOn(FoodRunRepository.prototype, 'send').mockResolvedValue({
      cash: [],
      participantIds: [ATTENDEE.userId],
      bookings: [booking],
    })
    vi.spyOn(Notifier.prototype, 'notify')
    const { audits, prepare } = captureAudits()

    const response = await setStatus(
      FoodRunStatus.ORDERED,
      OTHER_ATTENDEE,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(audits[0]).toMatchObject({ scope: 'staff', targetId: 4 })
    expect(audits[0]?.change).toMatchObject({ bookings: [booking] })
  })

  it("leaves the host's own change to the scope of the route", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'send').mockResolvedValue({
      cash: [],
      participantIds: [ATTENDEE.userId],
      bookings: [booking],
    })
    vi.spyOn(Notifier.prototype, 'notify')
    const { audits, prepare } = captureAudits()

    await setStatus(FoodRunStatus.ORDERED, ATTENDEE, prepare)

    expect(audits[0]?.scope).toBeUndefined()
  })

  it.each([
    [FoodRunStatus.OPEN, FoodRunStatus.OPEN],
    [FoodRunStatus.OPEN, FoodRunStatus.DELIVERED],
    [FoodRunStatus.ORDERED, FoodRunStatus.ORDERED],
    [FoodRunStatus.DELIVERED, FoodRunStatus.CANCELED],
    [FoodRunStatus.CANCELED, FoodRunStatus.ORDERED],
  ])(
    'should refuse a change from %s to %s before touching the run',
    async (from, to) => {
      vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
        foodRun({ status: from }),
      )
      const sendMock = vi.spyOn(FoodRunRepository.prototype, 'send')
      const cancelMock = vi.spyOn(FoodRunRepository.prototype, 'cancel')
      const setStatusMock = vi.spyOn(FoodRunRepository.prototype, 'setStatus')
      const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

      const response = await setStatus(to)

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('foodRunStatusInvalid')
      expect(sendMock).not.toHaveBeenCalled()
      expect(cancelMock).not.toHaveBeenCalled()
      expect(setStatusMock).not.toHaveBeenCalled()
      expect(notifyMock).not.toHaveBeenCalled()
    },
  )

  it('should answer with the code the repository refuses with and tell nobody', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(FoodRunRepository.prototype, 'send').mockRejectedValue(
      new FoodRunError(ErrorCodes.foodRunEmpty),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await setStatus(FoodRunStatus.ORDERED)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('foodRunEmpty')
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should refuse a user who neither hosts nor holds foodRunsManage', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const sendMock = vi.spyOn(FoodRunRepository.prototype, 'send')

    const response = await setStatus(FoodRunStatus.ORDERED, OTHER_ATTENDEE)

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('accessDenied')
    expect(sendMock).not.toHaveBeenCalled()
  })

  it("should let a holder of foodRunsManage cancel another's run", async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })
    const cancelMock = vi
      .spyOn(FoodRunRepository.prototype, 'cancel')
      .mockResolvedValue(canceledRun())

    const response = await setStatus(FoodRunStatus.CANCELED, OTHER_ATTENDEE)

    expect(response.statusCode).toBe(200)
    expect(cancelMock).toHaveBeenCalledExactlyOnceWith(
      4,
      OTHER_ATTENDEE.userId,
      expect.any(Date),
    )
  })

  it('should answer 404 for an unknown run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(null)

    const response = await setStatus(FoodRunStatus.ORDERED)

    expect(response.statusCode).toBe(404)
  })

  it('should reject an unknown status', async () => {
    const getMock = vi.spyOn(FoodRunRepository.prototype, 'get')

    const response = await setStatus('eaten')

    expect(response.statusCode).toBe(400)
    expect(getMock).not.toHaveBeenCalled()
  })
})
