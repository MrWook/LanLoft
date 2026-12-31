import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { NotificationKey } from '@repo/shared/src/api/notificationPaths'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import DutyShiftsRepository, {
  type ShiftBeforeUpdate,
  type UpdateResult,
} from '../../../db/repository/DutyShifts'
import SettingsRepository from '../../../db/repository/Settings'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import editDutyRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// The driver's error when the user was deleted between the route's check and the write
const missingUserError = () =>
  Object.assign(
    new Error(
      'Cannot add or update a child row: a foreign key constraint fails (`dutyShifts`, CONSTRAINT `dutyShifts_userId_users_id_fkey`)',
    ),
    { code: 'ER_NO_REFERENCED_ROW_2' },
  )

const validBody = {
  title: ' Bar ',
  userId: null,
  start: '2026-11-21T22:00:00.000Z',
  end: '2026-11-22T02:00:00.000Z',
  note: '',
  expectedUserId: null,
}

// The shift as the update found it: held by nobody, at the times of validBody
const updated = (previous: Partial<ShiftBeforeUpdate> = {}): UpdateResult => ({
  status: 'updated',
  previous: {
    userId: null,
    title: 'Bar',
    start: new Date('2026-11-21T22:00:00.000Z'),
    end: new Date('2026-11-22T02:00:00.000Z'),
    ...previous,
  },
})

const put = (payload: object, id = 3) =>
  injectAs(editDutyRoute, {
    method: 'PUT',
    url: `/tournaments/${id}`,
    payload,
  })

let notifyMock: MockInstance<Notifier['notify']>

beforeEach(() => {
  vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
    storedUser(),
  )
  notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('UTC')
})

describe('PUT /general/duty/:id', () => {
  it('should need the dutyEdit permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(editDutyRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'dutyEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should update the shift', async () => {
    const updateMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'update')
      .mockResolvedValue(updated())

    const response = await put(validBody)

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      3,
      {
        title: 'Bar',
        userId: null,
        start: new Date('2026-11-21T22:00:00.000Z'),
        end: new Date('2026-11-22T02:00:00.000Z'),
        note: null,
      },
      null,
    )
  })

  it('should answer 409 when the shift changed hands since the form loaded', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue({
      status: 'holderChanged',
    })

    const response = await put({ ...validBody, expectedUserId: 4 })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.dutyShiftHolderChanged,
    )
  })

  it('rejects end before start', async () => {
    const updateMock = vi.spyOn(DutyShiftsRepository.prototype, 'update')

    const response = await put({
      ...validBody,
      end: '2026-11-21T21:00:00.000Z',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutyShiftInvalid)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer userNotFound for an unknown user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const updateMock = vi.spyOn(DutyShiftsRepository.prototype, 'update')

    const response = await put({ ...validBody, userId: 99 })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue({
      status: 'notFound',
    })

    const response = await put(validBody, 99)

    expect(response.statusCode).toBe(404)
  })

  it('should answer userNotFound when the user is deleted before the write', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'update').mockRejectedValue(
      missingUserError(),
    )

    const response = await put({ ...validBody, userId: 21 })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
  })

  it.each(['1.5', '0', '-1'])('should reject the id %s', async (id) => {
    const updateMock = vi.spyOn(DutyShiftsRepository.prototype, 'update')

    const response = await injectAs(editDutyRoute, {
      method: 'PUT',
      url: `/tournaments/${id}`,
      payload: validBody,
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  describe('notifications', () => {
    // the editor of injectAs is user 5
    it('should tell the previous holder and the new one when the shift changes hands', async () => {
      vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
        updated({
          userId: 8,
          title: 'Old bar',
          end: new Date('2026-11-22T01:00:00.000Z'),
        }),
      )

      await put({ ...validBody, userId: 9, expectedUserId: 8 })

      expect(notifyMock).toHaveBeenCalledTimes(2)
      expect(notifyMock).toHaveBeenCalledWith(
        [8],
        NotificationKey.DUTY_SHIFT_UNASSIGNED,
        { title: 'Old bar', start: '22:00', end: '01:00' },
        5,
      )
      expect(notifyMock).toHaveBeenCalledWith(
        [9],
        NotificationKey.DUTY_SHIFT_ASSIGNED,
        { title: 'Bar', start: '22:00', end: '02:00' },
        5,
      )
    })

    it('should tell only the new holder of a shift nobody held', async () => {
      vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
        updated(),
      )

      await put({ ...validBody, userId: 9 })

      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [9],
        NotificationKey.DUTY_SHIFT_ASSIGNED,
        { title: 'Bar', start: '22:00', end: '02:00' },
        5,
      )
    })

    it('should tell the previous holder when the shift is unassigned', async () => {
      vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
        updated({ userId: 8 }),
      )

      await put({ ...validBody, expectedUserId: 8 })

      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [8],
        NotificationKey.DUTY_SHIFT_UNASSIGNED,
        { title: 'Bar', start: '22:00', end: '02:00' },
        5,
      )
    })

    it.each([
      ['start', { start: new Date('2026-11-21T23:00:00.000Z') }],
      ['end', { end: new Date('2026-11-22T03:00:00.000Z') }],
    ])(
      'should tell a kept holder that the %s moved',
      async (_moved, previous) => {
        vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
          updated({ userId: 8, ...previous }),
        )

        await put({ ...validBody, userId: 8, expectedUserId: 8 })

        expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
          [8],
          NotificationKey.DUTY_SHIFT_MOVED,
          { title: 'Bar', start: '22:00', end: '02:00' },
          5,
        )
      },
    )

    it('should tell nobody when only the title or the note changed', async () => {
      vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
        updated({ userId: 8, title: 'Old bar' }),
      )

      await put({ ...validBody, userId: 8, expectedUserId: 8, note: 'Cash' })

      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should still answer 200 when a notification fails', async () => {
      vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
        updated({ userId: 8 }),
      )
      notifyMock.mockRejectedValue(new Error('push down'))

      const response = await put({ ...validBody, userId: 9, expectedUserId: 8 })

      expect(response.statusCode).toBe(200)
      expect(notifyMock).toHaveBeenCalledTimes(2)
    })

    it.each(['notFound', 'holderChanged'] as const)(
      'should tell nobody when the update answers %s',
      async (status) => {
        vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue({
          status,
        })

        await put({ ...validBody, userId: 9, expectedUserId: 8 })

        expect(notifyMock).not.toHaveBeenCalled()
      },
    )
  })
})
