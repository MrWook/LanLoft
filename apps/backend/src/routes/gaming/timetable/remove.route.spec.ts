import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeTimetableRoute from './remove.route'

describe('DELETE /gaming/timetable/:id', () => {
  it('should remove the timetable entry', async () => {
    const removeMock = vi
      .spyOn(TimetableRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removeTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/timetable/4',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(removeMock).toHaveBeenCalledOnce()
    expect(removeMock).toHaveBeenCalledWith(4)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(TimetableRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/timetable/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(TimetableRepository.prototype, 'remove').mockResolvedValue(false)

    const app = await setupFastify()
    app.register(removeTimetableRoute, { prefix: '/timetable' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/timetable/99',
    })

    expect(response.statusCode).toBe(404)
  })
})
