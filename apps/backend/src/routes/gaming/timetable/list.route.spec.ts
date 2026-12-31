import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import setupFastify from '../../../../tests/setup/setupFastify'
import listTimetableRoute from './list.route'
import type { ListTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'

describe('GET /gaming/timetable/list', () => {
  it('should return timetable successfully', async () => {
    const mockTimetable = [
      {
        id: 1,
        title: 'Event 1',
        details: 'Details 1',
        start: new Date(),
        end: new Date(),
        updatedAt: new Date(),
      },
    ]

    const findAllMock = vi
      .spyOn(TimetableRepository.prototype, 'findAll')
      .mockResolvedValue(mockTimetable)

    const app = await setupFastify()
    app.register(listTimetableRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<ListTimetablePayloadSchema>()
    expect(payload).toHaveLength(1)
    expect(payload[0].title).toBe('Event 1')
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })
})
