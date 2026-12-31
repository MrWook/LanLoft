import { describe, expect, it, vi } from 'vitest'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeAnnouncementRoute from './remove.route'

describe('DELETE /general/announcements/:id', () => {
  it('should remove the announcement', async () => {
    const removeMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removeAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/announcements/4',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(removeMock).toHaveBeenCalledOnce()
    expect(removeMock).toHaveBeenCalledWith(4)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(AnnouncementsRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/announcements/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
