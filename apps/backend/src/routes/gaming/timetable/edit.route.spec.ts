import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import setupFastify from '../../../../tests/setup/setupFastify'
import editTimetableRoute from './edit.route'

describe('PUT /gaming/timetable/:id', () => {
  it('should update the entry with start and end converted to dates', async () => {
    const updateMock = vi
      .spyOn(TimetableRepository.prototype, 'update')
      .mockResolvedValue(undefined)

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

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(updateMock).toHaveBeenCalledOnce()
    expect(updateMock).toHaveBeenCalledWith(4, {
      title: 'CS2 Finals',
      details: 'Moved to the main stage',
      start: new Date('2026-10-17T19:00:00.000Z'),
      end: new Date('2026-10-17T21:00:00.000Z'),
    })
  })

  it('should reject an end that is not a date-time', async () => {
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
        title: 'CS2 Finals',
        details: 'Moved to the main stage',
        start: '2026-10-17T19:00:00.000Z',
        end: '2026-10-17T21:00:00.000Z',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
