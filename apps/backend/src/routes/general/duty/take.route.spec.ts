import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import takeDutyRoute from './take.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { missingReferenceError } from '~/tests/utils/missingReferenceError'

const shiftOf = (userId: number | null) => ({
  id: 3,
  title: 'Entrance desk',
  userId,
  start: new Date('2026-11-21T20:00:00.000Z'),
  end: new Date('2026-11-21T22:00:00.000Z'),
  note: null,
  offeredAt: userId === null ? null : new Date('2026-11-20T10:00:00.000Z'),
  remindedUserId: null,
  unheldNotifiedAt: null,
  seriesId: null,
})

const send = (url = '/general/duty/3/take') =>
  injectAs(takeDutyRoute, { method: 'POST', url }, undefined, '/general/duty')

// The taker is the logged in user 5, the previous holder is user 8
describe('POST /general/duty/:id/take', () => {
  let takeMock: MockInstance<DutyShiftsRepository['take']>
  let notifyMock: MockInstance<Notifier['notify']>
  let orgaMock: MockInstance<UsersRepository['findActiveIdsByGroupNames']>

  beforeEach(() => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(
      shiftOf(8),
    )
    takeMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'take')
      .mockResolvedValue({ previousUserId: 8 })
    vi.spyOn(UsersRepository.prototype, 'findById').mockImplementation(
      async (id: number) =>
        id === 5
          ? storedUser({ id: 5, username: 'user1', nickname: 'B' })
          : storedUser({ id, username: `user${id}`, nickname: null }),
    )
    orgaMock = vi
      .spyOn(UsersRepository.prototype, 'findActiveIdsByGroupNames')
      .mockResolvedValue([1, 5, 8, 9])
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need the dutyTake permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(takeDutyRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'dutyTake',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should tell the previous holder and the orga without taker and previous holder', async () => {
    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(takeMock).toHaveBeenCalledExactlyOnceWith(3, 5, expect.any(Date))
    expect(orgaMock).toHaveBeenCalledWith(['admin', 'orga'])
    expect(notifyMock).toHaveBeenCalledTimes(2)
    expect(notifyMock).toHaveBeenNthCalledWith(
      1,
      [8],
      NotificationKey.DUTY_SHIFT_TAKEN,
      { name: 'B', title: 'Entrance desk' },
    )
    expect(notifyMock).toHaveBeenNthCalledWith(
      2,
      [1, 9],
      NotificationKey.DUTY_SHIFT_TAKEN_ORGA,
      { name: 'B', title: 'Entrance desk', previous: 'user8' },
    )
  })

  it('should only tell the orga about the take of an unassigned shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(
      shiftOf(null),
    )
    takeMock.mockResolvedValue({ previousUserId: null })

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [1, 8, 9],
      NotificationKey.DUTY_SHIFT_CLAIMED,
      { name: 'B', title: 'Entrance desk' },
    )
  })

  it('should name the holder the take replaced, not the one read before it', async () => {
    // An admin gave the shift to user 7 after the route read it with user 8, and user 7 offered it
    takeMock.mockResolvedValue({ previousUserId: 7 })

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenNthCalledWith(
      1,
      [7],
      NotificationKey.DUTY_SHIFT_TAKEN,
      { name: 'B', title: 'Entrance desk' },
    )
    expect(notifyMock).toHaveBeenNthCalledWith(
      2,
      [1, 8, 9],
      NotificationKey.DUTY_SHIFT_TAKEN_ORGA,
      { name: 'B', title: 'Entrance desk', previous: 'user7' },
    )
  })

  it('should answer 409 and stay quiet when the shift was taken or has started', async () => {
    takeMock.mockResolvedValue(null)

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutyShiftTaken)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should answer userNotFound and stay quiet when the taker is deleted mid-request', async () => {
    takeMock.mockRejectedValue(
      missingReferenceError('dutyShifts', 'dutyShifts_userId_users_id_fkey'),
    )

    const response = await send()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await send('/general/duty/99/take')

    expect(response.statusCode).toBe(404)
    expect(takeMock).not.toHaveBeenCalled()
  })

  it('should answer 200 when looking up the recipients fails after the write', async () => {
    vi.spyOn(
      UsersRepository.prototype,
      'findActiveIdsByGroupNames',
    ).mockRejectedValue(new Error('down'))

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).not.toHaveBeenCalled()
  })
})
