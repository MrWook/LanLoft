import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import setupFastify from '../../../../tests/setup/setupFastify'
import { ADMIN_ANNOUNCEMENTS_LIMIT } from '@repo/shared/src/api/admin/announcements/listAdminAnnouncements.schema'
import listAdminAnnouncementsRoute from './list.route'

describe('GET /admin/announcements', () => {
  // The permission check reads the name, a renamed route would lose the permissions granted for it
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listAdminAnnouncementsRoute, {
      prefix: '/announcements',
    })

    expect(routes).toContainEqual({
      method: 'GET',
      config: { name: 'announcementsAdminList', isPermissionNeeded: true },
    })
  })

  it('should list the newest announcements with their recipients', async () => {
    const findMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewestWithRecipients')
      .mockResolvedValue([
        {
          id: 2,
          message: 'Deine Pizza ist fertig',
          createdAt: new Date('2019-11-22T12:00:00.000Z'),
          isTargeted: true,
          takeoverUntil: null,
          recipients: [{ id: 5, username: 'anna' }],
        },
        {
          id: 1,
          message: 'Pizza ist da',
          createdAt: new Date('2019-11-21T12:00:00.000Z'),
          isTargeted: false,
          takeoverUntil: new Date('2019-11-21T12:02:00.000Z'),
          recipients: [],
        },
      ])

    const app = await setupFastify()
    app.register(listAdminAnnouncementsRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
    })

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledExactlyOnceWith(ADMIN_ANNOUNCEMENTS_LIMIT)
    expect(response.json()).toEqual([
      {
        id: 2,
        message: 'Deine Pizza ist fertig',
        createdAt: '2019-11-22T12:00:00.000Z',
        isTargeted: true,
        takeoverUntil: null,
        recipients: [{ id: 5, username: 'anna' }],
      },
      {
        id: 1,
        message: 'Pizza ist da',
        createdAt: '2019-11-21T12:00:00.000Z',
        isTargeted: false,
        takeoverUntil: '2019-11-21T12:02:00.000Z',
        recipients: [],
      },
    ])
  })
})
