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
import createDutyRoute from './create.route'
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
  title: ' Entrance desk ',
  userId: 5,
  start: '2026-11-21T22:00:00.000Z',
  end: '2026-11-22T02:00:00.000Z',
  note: ' Cash box ',
}

const post = (payload: object) =>
  injectAs(createDutyRoute, {
    method: 'POST',
    url: '/tournaments',
    payload,
  })

beforeEach(() => {
  vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
    storedUser(),
  )
})

describe('POST /general/duty', () => {
  it('should need the dutyCreate permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(createDutyRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'dutyCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should create a shift over midnight with trimmed texts', async () => {
    const createMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'create')
      .mockResolvedValue(8)

    const response = await post(validBody)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 8 })
    expect(createMock).toHaveBeenCalledWith({
      title: 'Entrance desk',
      userId: 5,
      start: new Date('2026-11-21T22:00:00.000Z'),
      end: new Date('2026-11-22T02:00:00.000Z'),
      note: 'Cash box',
    })
  })

  it('should create an unassigned shift without a note', async () => {
    const createMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'create')
      .mockResolvedValue(8)

    await post({ ...validBody, userId: null, note: '  ' })

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: null, note: null }),
    )
  })

  it('should answer userNotFound for an unknown user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const createMock = vi.spyOn(DutyShiftsRepository.prototype, 'create')

    const response = await post(validBody)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should answer userNotFound when the user is deleted before the write', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'create').mockRejectedValue(
      missingUserError(),
    )

    const response = await post(validBody)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
  })

  it.each([
    ['before', '2026-11-21T21:00:00.000Z'],
    ['at', '2026-11-21T22:00:00.000Z'],
  ])('rejects end %s start', async (_name, end) => {
    const createMock = vi.spyOn(DutyShiftsRepository.prototype, 'create')

    const response = await post({ ...validBody, end })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutyShiftInvalid)
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a title over 64 characters', { title: 'x'.repeat(65) }],
    ['a blank title', { title: '   ' }],
    ['a note over 255 characters', { note: 'y'.repeat(256) }],
    ['a start that is no date', { start: 'tomorrow' }],
  ])('should reject %s', async (_name, overrides) => {
    const createMock = vi.spyOn(DutyShiftsRepository.prototype, 'create')

    const response = await post({ ...validBody, ...overrides })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
