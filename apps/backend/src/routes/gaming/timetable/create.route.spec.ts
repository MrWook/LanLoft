import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import { TIMETABLE_TITLE_MAX_LENGTH } from '@repo/shared/src/api/gaming/timetable/createTimetable.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTimetableRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

describe('POST /gaming/timetable', () => {
  it('should create a timetable entry with start and end converted to dates', async () => {
    const createMock = vi
      .spyOn(TimetableRepository.prototype, 'create')
      .mockResolvedValue({ id: 12 })

    const app = await setupFastify()
    app.register(createTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'POST',
      url: '/timetable',
      payload: {
        title: 'CS2 Tournament',
        details: 'Bracket starts in hall B',
        start: '2026-10-16T18:00:00.000Z',
        end: '2026-10-16T22:30:00.000Z',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 12 })
    expect(createMock).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith({
      title: 'CS2 Tournament',
      details: 'Bracket starts in hall B',
      start: new Date('2026-10-16T18:00:00.000Z'),
      end: new Date('2026-10-16T22:30:00.000Z'),
    })
  })

  it('should reject a start that is not a date-time', async () => {
    const createMock = vi.spyOn(TimetableRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'POST',
      url: '/timetable',
      payload: {
        title: 'CS2 Tournament',
        details: 'Bracket starts in hall B',
        start: 'friday evening',
        end: '2026-10-16T22:30:00.000Z',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  // ajv-formats took both, and they answered 500: the leap second as an Invalid Date, the year from MariaDB
  it.each([
    ['a leap second', '2026-12-31T23:59:60Z'],
    ['a year MariaDB does not store', '0999-10-16T18:00:00.000Z'],
  ])('should reject %s as a validation error', async (_, start) => {
    const createMock = vi.spyOn(TimetableRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'POST',
      url: '/timetable',
      payload: {
        title: 'CS2 Tournament',
        details: 'Bracket starts in hall B',
        start,
        end: '2026-12-31T23:59:59.000Z',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['before', '2026-10-17T18:00:00.000Z'],
    ['at', '2026-10-17T19:00:00.000Z'],
  ])('should reject an end %s the start', async (_, end) => {
    const createMock = vi.spyOn(TimetableRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'POST',
      url: '/timetable',
      payload: {
        title: 'CS2 Finals',
        details: 'Main stage',
        start: '2026-10-17T19:00:00.000Z',
        end,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('timetableEntryInvalid')
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    [
      'a title longer than its column',
      {
        title: 'a'.repeat(TIMETABLE_TITLE_MAX_LENGTH + 1),
        details: '',
        start: '2026-10-16T18:00:00.000Z',
        end: '2026-10-16T22:30:00.000Z',
      },
    ],
  ])('should refuse %s', async (_, payload) => {
    const createMock = vi.spyOn(TimetableRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'POST',
      url: '/timetable',
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
