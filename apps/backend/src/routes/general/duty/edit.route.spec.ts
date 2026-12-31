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
import { dutyShiftRow } from '../../../../tests/duty/fixtures'
import editDutyRoute from './edit.route'

const validBody = {
  title: ' Bar ',
  userId: null,
  start: '2026-11-21T22:00:00.000Z',
  end: '2026-11-22T02:00:00.000Z',
  note: '',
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
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(
      dutyShiftRow(),
    )
    const updateMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'update')
      .mockResolvedValue()

    const response = await put(validBody)

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(3, {
      title: 'Bar',
      userId: null,
      start: new Date('2026-11-21T22:00:00.000Z'),
      end: new Date('2026-11-22T02:00:00.000Z'),
      note: null,
    })
  })

  it('rejects end before start', async () => {
    const updateMock = vi.spyOn(DutyShiftsRepository.prototype, 'update')

    const response = await put({
      ...validBody,
      end: '2026-11-21T21:00:00.000Z',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe(ErrorCodes.dutyShiftInvalid)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer userNotFound for an unknown user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const updateMock = vi.spyOn(DutyShiftsRepository.prototype, 'update')

    const response = await put({ ...validBody, userId: 99 })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe(ErrorCodes.userNotFound)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(null)
    const updateMock = vi.spyOn(DutyShiftsRepository.prototype, 'update')

    const response = await put(validBody, 99)

    expect(response.statusCode).toBe(404)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
