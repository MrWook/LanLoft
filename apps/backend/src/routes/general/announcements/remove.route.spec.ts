import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeAnnouncementRoute from './remove.route'

describe('DELETE /general/announcements/:id', () => {
  // The permission check reads the name, a renamed route would lose the permissions granted for it
  it('should need a permission and publish the announcements topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(removeAnnouncementRoute, { prefix: '/announcements' })

    expect(routes).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'announcementsDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
        },
      },
    ])
  })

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

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(AnnouncementsRepository.prototype, 'remove').mockResolvedValue(
      false,
    )

    const app = await setupFastify()
    app.register(removeAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/announcements/99',
    })

    expect(response.statusCode).toBe(404)
  })
})
