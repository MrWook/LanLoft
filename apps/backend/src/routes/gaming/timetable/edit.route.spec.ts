import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import setupFastify from '../../../../tests/setup/setupFastify'
import editTimetableRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const loaded = {
  title: 'CS2 Finals',
  details: 'On the side stage',
  start: '2026-10-17T18:00:00.000Z',
  end: '2026-10-17T20:00:00.000Z',
}

describe('PUT /gaming/timetable/:id', () => {
  it('should update the entry with start and end converted to dates', async () => {
    const updateMock = vi
      .spyOn(TimetableRepository.prototype, 'update')
      .mockResolvedValue('updated')

    const app = await setupFastify()
    app.register(editTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4',
      payload: {
        loaded,
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end: '2026-10-17T21:00:00.000Z',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(updateMock).toHaveBeenCalledOnce()
    expect(updateMock).toHaveBeenCalledWith(
      4,
      {
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: new Date('2026-10-17T19:00:00.000Z'),
        end: new Date('2026-10-17T21:00:00.000Z'),
      },
      {
        ...loaded,
        start: new Date(loaded.start),
        end: new Date(loaded.end),
      },
    )
  })

  // another edit saved meanwhile, this one would undo it unseen
  it('should answer 409 for an entry that changed since it was loaded', async () => {
    vi.spyOn(TimetableRepository.prototype, 'update').mockResolvedValue(
      'changed',
    )

    const app = await setupFastify()
    app.register(editTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4',
      payload: {
        loaded,
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end: '2026-10-17T21:00:00.000Z',
      },
    })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('timetableEntryChanged')
  })

  it('should reject an edit without the loaded entry', async () => {
    const updateMock = vi.spyOn(TimetableRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4',
      payload: {
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end: '2026-10-17T21:00:00.000Z',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject an end that is not a date-time', async () => {
    const updateMock = vi.spyOn(TimetableRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4',
      payload: {
        loaded,
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end: 'later',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(TimetableRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/abc',
      payload: {
        loaded,
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end: '2026-10-17T21:00:00.000Z',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(TimetableRepository.prototype, 'update').mockResolvedValue(
      'notFound',
    )

    const app = await setupFastify()
    app.register(editTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/99',
      payload: {
        loaded,
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end: '2026-10-17T21:00:00.000Z',
      },
    })

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['before', '2026-10-17T18:00:00.000Z'],
    ['at', '2026-10-17T19:00:00.000Z'],
  ])('should reject an end %s the start', async (_, end) => {
    const updateMock = vi.spyOn(TimetableRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4',
      payload: {
        loaded,
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('timetableEntryInvalid')
    expect(updateMock).not.toHaveBeenCalled()
  })
})
