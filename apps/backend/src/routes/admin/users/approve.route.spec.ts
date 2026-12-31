import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import setupFastify from '../../../../tests/setup/setupFastify'
import approveRoute from './approve.route'

describe('POST /admin/users/approve', () => {
  it('should need a permission and publish the attendees and the users', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(approveRoute)

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'usersApprove',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
        },
      },
    ])
  })

  it('should answer only the users it approved', async () => {
    const approveMock = vi
      .spyOn(UsersRepository.prototype, 'approve')
      .mockResolvedValue([2])

    const app = await setupFastify()
    app.register(approveRoute)
    const response = await app.inject({
      method: 'POST',
      url: '/approve',
      payload: { userIds: [2, 3] },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ approved: [2] })
    expect(approveMock).toHaveBeenCalledWith([2, 3])
  })

  it('should tell only the users it approved', async () => {
    vi.spyOn(UsersRepository.prototype, 'approve').mockResolvedValue([2])
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue()

    const app = await setupFastify()
    app.addHook('onRequest', async (request) => {
      request.user = {
        userId: 1,
        username: 'admin',
        permissionGroupId: 1,
        isSuper: true,
        exp: new Date(),
      }
    })
    app.register(approveRoute)
    const response = await app.inject({
      method: 'POST',
      url: '/approve',
      payload: { userIds: [2, 3] },
    })

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledWith(
      [2],
      NotificationKey.SIGN_UP_APPROVED,
      {},
      1,
    )
  })

  it.each([[[]], [Array.from({ length: 201 }, (_, index) => index + 1)]])(
    'should reject %# an empty or too long list',
    async (userIds) => {
      const approveMock = vi.spyOn(UsersRepository.prototype, 'approve')

      const app = await setupFastify()
      app.register(approveRoute)
      const response = await app.inject({
        method: 'POST',
        url: '/approve',
        payload: { userIds },
      })

      expect(response.statusCode).toBe(400)
      expect(approveMock).not.toHaveBeenCalled()
    },
  )
})
