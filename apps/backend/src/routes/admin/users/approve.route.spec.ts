import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import setupFastify from '../../../../tests/setup/setupFastify'
import getDrizzleClient, {
  type DrizzleSetup,
} from '../../../../tests/setup/getDrizzleClient'
import UsersTestRepository from '../../../../tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '../../../../tests/db/repositories/PermissionGroupsTest'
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
      .mockResolvedValue(true)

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

  it.each([
    [[]],
    [Array.from({ length: 201 }, (_, index) => index + 1)],
    [[2, 3, 2]],
  ])(
    'should reject %# an empty, too long or repeating list',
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

  // The specs above mock the repository. This one runs the route against the test database, so the body the route
  // passes on and the query that answers it are checked together.
  describe('against the database', () => {
    let drizzleSetup: DrizzleSetup
    let usersRepository: UsersTestRepository
    let permissionGroupId: number

    beforeAll(async () => {
      drizzleSetup = await getDrizzleClient()
      usersRepository = new UsersTestRepository(drizzleSetup.db)
      permissionGroupId = (
        await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
      ).id
    })

    afterAll(async () => {
      await drizzleSetup.stop()
    })

    it('should approve the registered users once', async () => {
      const registered = await usersRepository.seedEntry({
        permissionGroupId,
        status: UserStatus.REGISTERED,
      })
      const blocked = await usersRepository.seedEntry({
        permissionGroupId,
        status: UserStatus.BLOCKED,
      })
      const app = await setupFastify({ db: drizzleSetup.db })
      app.register(approveRoute)
      const approve = () =>
        app.inject({
          method: 'POST',
          url: '/approve',
          payload: { userIds: [registered.id, blocked.id] },
        })

      const first = await approve()
      // Another desk that sends the same selection a moment later.
      const second = await approve()

      expect(first.json()).toEqual({ approved: [registered.id] })
      expect(second.json()).toEqual({ approved: [] })
      expect((await usersRepository.findById(registered.id))?.status).toBe(
        UserStatus.ACTIVE,
      )
      expect((await usersRepository.findById(blocked.id))?.status).toBe(
        UserStatus.BLOCKED,
      )
    })
  })
})
