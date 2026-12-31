import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import pluginRoutes from '@fastify/routes'
import { type FastifyInstance, type RouteOptions } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import UsersRepository from '../../../db/repository/Users'
import PermissionsRepository from '../../../db/repository/Permissions'
import DownloadsRepository from '../../../db/repository/Downloads'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import setupFastify from '../../../../tests/setup/setupFastify'
import getDrizzleClient, {
  type DrizzleSetup,
} from '../../../../tests/setup/getDrizzleClient'
import UsersTestRepository from '../../../../tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '../../../../tests/db/repositories/PermissionGroupsTest'
import approveRoute from './approve.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user; the requester is in group 1
const setRequester = (app: FastifyInstance, isSuper: boolean) => {
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 1,
      username: 'admin',
      permissionGroupId: 1,
      isSuper,
      exp: new Date(),
    }
  })
}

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
    vi.spyOn(DownloadsRepository.prototype, 'countMustHaves').mockResolvedValue(
      0,
    )

    const app = await setupFastify()
    app.register(approveRoute)
    const response = await app.inject({
      method: 'POST',
      url: '/approve',
      payload: { userIds: [2, 3] },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ approved: [2] })
    expect(approveMock).toHaveBeenCalledWith([2, 3], expect.any(Function))
  })

  it('should approve nobody when the must-haves cannot be counted', async () => {
    const approveMock = vi
      .spyOn(UsersRepository.prototype, 'approve')
      .mockResolvedValue([2])
    vi.spyOn(DownloadsRepository.prototype, 'countMustHaves').mockRejectedValue(
      new Error('count failed'),
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(approveRoute)
    const response = await app.inject({
      method: 'POST',
      url: '/approve',
      payload: { userIds: [2] },
    })

    // The users stay registered, so the approval can be repeated.
    expect(response.statusCode).toBe(500)
    expect(approveMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  // group 3 holds a permission group 1 doesn't; the mock runs the check on the locked rows like the repository
  it.each([
    [false, 403],
    [true, 200],
  ])(
    'should approve a user of a group that holds more only for a super user (%s)',
    async (isSuper, statusCode) => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findHeldRouteNames',
      ).mockImplementation(async (groupId) =>
        groupId === 3 ? ['usersApprove', 'settingsEdit'] : ['usersApprove'],
      )
      vi.spyOn(UsersRepository.prototype, 'approve').mockImplementation(
        async (userIds, check) => {
          await check?.({ permissionGroupId: 3 })
          return userIds
        },
      )
      vi.spyOn(
        DownloadsRepository.prototype,
        'countMustHaves',
      ).mockResolvedValue(0)
      vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)

      const app = await setupFastify()
      setRequester(app, isSuper)
      await app.register(pluginRoutes)
      app.register(approveRoute)
      app.post(
        '/settings',
        { config: { name: 'settingsEdit', isPermissionNeeded: true } },
        async () => 'ok',
      )
      const response = await app.inject({
        method: 'POST',
        url: '/approve',
        payload: { userIds: [2] },
      })

      expect(response.statusCode).toBe(statusCode)
      if (statusCode === 403) {
        expect(response.json<ErrorBody>().code).toBe('permissionNotHeld')
      }
    },
  )

  it.each([
    ['sends mustHaveCount with the approval push', 3],
    ['sends a zero mustHaveCount without must-haves', 0],
  ])('%s', async (_, mustHaveCount) => {
    vi.spyOn(UsersRepository.prototype, 'approve').mockResolvedValue([2])
    vi.spyOn(DownloadsRepository.prototype, 'countMustHaves').mockResolvedValue(
      mustHaveCount,
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    const app = await setupFastify()
    setRequester(app, true)
    app.register(approveRoute)
    const response = await app.inject({
      method: 'POST',
      url: '/approve',
      payload: { userIds: [2] },
    })

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledWith(
      [2],
      NotificationKey.SIGN_UP_APPROVED,
      { mustHaveCount },
      1,
    )
  })

  it('should tell only the users it approved', async () => {
    vi.spyOn(UsersRepository.prototype, 'approve').mockResolvedValue([2])
    vi.spyOn(DownloadsRepository.prototype, 'countMustHaves').mockResolvedValue(
      0,
    )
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
      { mustHaveCount: 0 },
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
      setRequester(app, true)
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
