import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import UsersRepository from '../../../db/repository/Users'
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

const put = (payload: object, id = 3) =>
  injectAs(editDutyRoute, {
    method: 'PUT',
    url: `/tournaments/${id}`,
    payload,
  })

beforeEach(() => {
  vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
    storedUser(),
  )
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
      .mockResolvedValue('updated')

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
    vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
      'holderChanged',
    )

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
    vi.spyOn(DutyShiftsRepository.prototype, 'update').mockResolvedValue(
      'notFound',
    )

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
})
