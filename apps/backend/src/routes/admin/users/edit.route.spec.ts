import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import mockNameLock from '../../../../tests/users/mockNameLock'
import bcrypt from 'bcrypt'
import pluginRoutes from '@fastify/routes'
import type { RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import type { UsersTable, UsersTableNew } from '../../../db/schema/users'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import DownloadsRepository from '../../../db/repository/Downloads'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import LiveUpdatesService from '../../../services/LiveUpdates'
import editUserRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async ({ isSuper = false, viewAsGroupId = 0 } = {}) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.decorate('liveUpdates', new LiveUpdatesService())
  await registerJwt(app)
  // the form sends the values it loaded; unless a test sends others, those of the row the repository locks
  app.addHook('preValidation', async (request) => {
    const payload = request.body as Record<string, unknown> | undefined
    if (payload && !('loaded' in payload)) {
      payload.loaded = {
        status: lockedUser.status,
        permissionGroupId: lockedUser.permissionGroupId,
        mustChangePassword: lockedUser.mustChangePassword,
        isSuper: lockedUser.isSuper,
      }
    }
  })
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 1,
      username: 'admin',
      permissionGroupId: 1,
      isSuper,
      exp: new Date(),
      ...(viewAsGroupId > 0 && {
        viewAs: {
          permissionGroupId: viewAsGroupId,
          name: 'crew',
          isViewerSuper: isSuper,
        },
      }),
    }
  })
  await app.register(pluginRoutes)
  app.register(editUserRoute, { prefix: '/edit' })
  app.post(
    '/settings',
    { config: { name: 'settingsEdit', isPermissionNeeded: true } },
    async () => 'ok',
  )
  await app.ready()
  return app
}

// the requester is in group 1, the edited user in group 2; group 3 holds a permission group 1 doesn't
const groupPermissions: Record<number, string[]> = {
  1: ['usersEdit'],
  2: ['usersEdit', 'profileUpdate'],
  3: ['usersEdit', 'settingsEdit'],
}

const existingUser = {
  id: 3,
  username: 'user1',
  password: 'existing-hash',
  status: UserStatus.ACTIVE,
  isSuper: false,
  mustChangePassword: false,
  passwordChangedAt: null,
  isSimulated: false,
  quietHoursMode: QuietHoursMode.DEFAULT,
  quietHoursStart: null,
  quietHoursEnd: null,
  doNotDisturbUntil: null,
  nickname: null,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  paidAt: null,
  checkedInAt: null,
  permissionGroupId: 2,
}

let lockedUser: UsersTable = existingUser

// Stands in for the update of the repository: it runs the route's check on the row it locked and stores only once the
// check passed, so the returned mock tells what was stored
const mockUser = (
  current: UsersTable,
  result: UsersTable | null = existingUser,
) => {
  lockedUser = current
  vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(current)
  const storeMock = vi.fn<(id: number, data: Partial<UsersTableNew>) => void>()
  vi.spyOn(UsersRepository.prototype, 'update').mockImplementation(
    async function (this: UsersRepository, id, data, check) {
      await check?.(current, this)
      storeMock(id, data)
      return result
    },
  )
  return storeMock
}

const body = {
  username: 'user1',
  password: '',
  status: UserStatus.ACTIVE,
  permissionGroupId: 2,
  mustChangePassword: false,
}

describe('PUT /admin/users/edit/:id', () => {
  let nameLockMock: ReturnType<typeof mockNameLock>

  beforeEach(() => {
    lockedUser = existingUser
    vi.spyOn(UsersRepository.prototype, 'isNameTaken').mockResolvedValue(false)
    vi.spyOn(UsersRepository.prototype, 'countSuperUsers').mockResolvedValue(1)
    nameLockMock = mockNameLock()
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockImplementation(async (groupId) => groupPermissions[groupId])
  })

  it('should publish every topic that shows the name or status of a user', async () => {
    const app = await setupFastify()
    const configs: RouteOptions['config'][] = []
    app.addHook('onRoute', ({ config }) => {
      configs.push(config)
    })
    await app.register(editUserRoute, { prefix: '/edit' })

    expect(configs).toEqual([
      {
        isPermissionNeeded: true,
        name: 'usersEdit',
        liveUpdateTopics: [
          LiveUpdateTopic.ATTENDEES,
          LiveUpdateTopic.USERS,
          LiveUpdateTopic.SEATING,
          LiveUpdateTopic.HELP_DESK,
          LiveUpdateTopic.ANNOUNCEMENTS,
          LiveUpdateTopic.BOARD,
          LiveUpdateTopic.DUTY,
          LiveUpdateTopic.FOOD_RUNS,
          LiveUpdateTopic.PLAYING,
          LiveUpdateTopic.GAME_SEARCH,
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ORDERS,
          LiveUpdateTopic.PERMISSIONS,
          LiveUpdateTopic.PERMISSION_GROUPS,
        ],
      },
    ])
  })

  it('closes the sockets of a user who is blocked', async () => {
    mockUser(existingUser)
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, status: UserStatus.BLOCKED },
    })

    expect(response.statusCode).toBe(200)
    expect(closeUser).toHaveBeenCalledWith(3)
  })

  it('closes the sockets of a user who moves to another group', async () => {
    mockUser(existingUser)
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, permissionGroupId: 1 },
    })

    expect(response.statusCode).toBe(200)
    expect(closeUser).toHaveBeenCalledWith(3)
  })

  it('closes no socket when only the name changes', async () => {
    mockUser(existingUser)
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'renamed' },
    })

    expect(response.statusCode).toBe(200)
    expect(closeUser).not.toHaveBeenCalled()
  })

  it('closes no socket when the block is refused', async () => {
    mockUser(existingUser, null)
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, status: UserStatus.BLOCKED },
    })

    expect(response.statusCode).toBe(400)
    expect(closeUser).not.toHaveBeenCalled()
  })

  it('should hash a new password before storing it', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'renamed', password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const [id, storedUser] = updateMock.mock.calls[0]
    expect(id).toBe(3)
    expect(storedUser).toMatchObject({ username: 'renamed' })
    expect(await bcrypt.compare('new-secret', storedUser.password ?? '')).toBe(
      true,
    )
  })

  // whoever knew the old password, e.g. on a computer left logged in, is logged out
  it('should end the sessions of the user with a new password', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const { passwordChangedAt } = updateMock.mock.calls[0][1]
    expect(passwordChangedAt).toBeInstanceOf(Date)
    expect(passwordChangedAt!.getMilliseconds()).toBe(0)
    // the admin's own session is another one's
    expect(response.cookies).toHaveLength(0)
  })

  it('should keep the view of an admin who sets their own password', async () => {
    mockUser({ ...existingUser, id: 1, username: 'admin' })
    const app = await setupApp({ viewAsGroupId: 3 })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/1',
      payload: { ...body, username: 'admin', password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(app.jwt.verify(cookie!.value)).toMatchObject({ viewAsGroupId: 3 })
  })

  it('should keep the session of an admin who sets their own password', async () => {
    const updateMock = mockUser({
      ...existingUser,
      id: 1,
      username: 'admin',
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/1',
      payload: { ...body, username: 'admin', password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const { passwordChangedAt } = updateMock.mock.calls[0][1]
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(app.jwt.verify(cookie!.value)).toMatchObject({
      userId: 1,
      username: 'admin',
      passwordChangedAt: passwordChangedAt!.getTime() / 1000,
    })
  })

  it('should answer userNotFound and tell nobody when the user was deleted since the read', async () => {
    mockUser({ ...existingUser, status: UserStatus.REGISTERED }, null)
    vi.spyOn(DownloadsRepository.prototype, 'countMustHaves').mockResolvedValue(
      0,
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: body,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it.each([
    ['sends mustHaveCount with the approval push', 2],
    ['sends a zero mustHaveCount without must-haves', 0],
  ])(
    'should tell a registered user that they were activated and %s',
    async (_, mustHaveCount) => {
      mockUser({
        ...existingUser,
        status: UserStatus.REGISTERED,
      })
      vi.spyOn(
        DownloadsRepository.prototype,
        'countMustHaves',
      ).mockResolvedValue(mustHaveCount)
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: body,
      })

      expect(response.statusCode).toBe(200)
      expect(notifyMock).toHaveBeenCalledWith(
        [3],
        NotificationKey.SIGN_UP_APPROVED,
        { mustHaveCount },
        1,
      )
    },
  )

  it('should tell a registered user that they were activated', async () => {
    mockUser({
      ...existingUser,
      status: UserStatus.REGISTERED,
    })
    vi.spyOn(DownloadsRepository.prototype, 'countMustHaves').mockResolvedValue(
      0,
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: body,
    })

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledWith(
      [3],
      NotificationKey.SIGN_UP_APPROVED,
      { mustHaveCount: 0 },
      1,
    )
  })

  it('should store nothing when the must-haves cannot be counted', async () => {
    const storeMock = mockUser({
      ...existingUser,
      status: UserStatus.REGISTERED,
    })
    vi.spyOn(DownloadsRepository.prototype, 'countMustHaves').mockRejectedValue(
      new Error('count failed'),
    )
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: body,
    })

    // The user stays registered, so the edit can be repeated.
    expect(response.statusCode).toBe(500)
    expect(storeMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it.each([
    ['an active user is edited', UserStatus.ACTIVE, UserStatus.ACTIVE],
    ['a registered user is blocked', UserStatus.REGISTERED, UserStatus.BLOCKED],
    ['a blocked user is activated', UserStatus.BLOCKED, UserStatus.ACTIVE],
  ])('should tell nobody when %s', async (_, before, after) => {
    mockUser({
      ...existingUser,
      status: before,
    })
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, status: after },
    })

    expect(response.statusCode).toBe(200)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should keep the existing password when none is sent', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, status: UserStatus.BLOCKED },
    })

    expect(response.statusCode).toBe(200)
    // Without a hash, so a password the user set since the dialog opened stays, and without the time of a change, so
    // the sessions of the user go on
    const unchanged: Partial<typeof body> = { ...body }
    delete unchanged.password
    expect(updateMock).toHaveBeenCalledWith(3, {
      ...unchanged,
      status: UserStatus.BLOCKED,
    })
  })

  it.each([true, false])(
    'should store the password change flag as %s',
    async (mustChangePassword) => {
      const updateMock = mockUser({
        ...existingUser,
        mustChangePassword: !mustChangePassword,
      })
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, mustChangePassword },
      })

      expect(response.statusCode).toBe(200)
      expect(updateMock.mock.calls[0][1]).toMatchObject({ mustChangePassword })
    },
  )

  it('should reject a request without the password change flag', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp()
    const withoutFlag: Partial<typeof body> = { ...body }
    delete withoutFlag.mustChangePassword

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: withoutFlag,
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should fail for an unknown user', async () => {
    const updateMock = mockUser(existingUser)
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/99',
      payload: body,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'The user could not be found',
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['permission group', { permissionGroupId: 3 }],
    ['status', { status: UserStatus.BLOCKED }],
  ])('should not allow changing the %s of a super user', async (_, change) => {
    const updateMock = mockUser({
      ...existingUser,
      isSuper: true,
    })
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, ...change },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'Cannot change specific superuser data',
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['username', { username: 'hijacked' }],
    ['password', { password: 'new-secret' }],
    ['unchanged data', {}],
  ])(
    'should not allow a non-super user to edit a super user (%s)',
    async (_, change) => {
      const updateMock = mockUser({
        ...existingUser,
        isSuper: true,
      })
      const app = await setupApp({ isSuper: false })

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, ...change },
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().message).toBe(
        'Cannot change specific superuser data',
      )
      expect(updateMock).not.toHaveBeenCalled()
    },
  )

  it('should store only the fields of the form', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: {
        ...body,
        password: 'new-secret',
        id: 1,
        nickname: 'squatter',
        paidAt: '2026-01-01T00:00:00.000Z',
        checkedInAt: '2026-01-01T00:00:00.000Z',
        passwordChangedAt: 1,
      },
    })

    expect(response.statusCode).toBe(200)
    const [, storedUser] = updateMock.mock.calls[0]
    expect(Object.keys(storedUser).sort()).toEqual([
      'mustChangePassword',
      'password',
      'passwordChangedAt',
      'permissionGroupId',
      'status',
      'username',
    ])
  })

  it('should not let a non-super user make a user a super user', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp({ isSuper: false })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, isSuper: true },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('superUserChange')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should let a super user make a user a super user', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, isSuper: true },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock.mock.calls[0][1]).toMatchObject({ isSuper: true })
  })

  it('should let a super user take the flag and the group of another super user', async () => {
    const updateMock = mockUser({
      ...existingUser,
      isSuper: true,
    })
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, isSuper: false, permissionGroupId: 3 },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock.mock.calls[0][1]).toMatchObject({
      isSuper: false,
      permissionGroupId: 3,
    })
  })

  it('should not let a super user take the flag from themselves', async () => {
    const updateMock = mockUser({
      ...existingUser,
      id: 1,
      isSuper: true,
    })
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/1',
      payload: { ...body, isSuper: false },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('superUserChange')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should allow a super user to change the credentials of a super user', async () => {
    const updateMock = mockUser({
      ...existingUser,
      isSuper: true,
    })
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'renamed', password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const [, storedUser] = updateMock.mock.calls[0]
    expect(storedUser).toMatchObject({ username: 'renamed' })
    expect(await bcrypt.compare('new-secret', storedUser.password ?? '')).toBe(
      true,
    )
  })

  // whoever knew the old password, e.g. on a computer left logged in, is logged out
  it('should end the sessions of the user with a new password', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const { passwordChangedAt } = updateMock.mock.calls[0][1]
    expect(passwordChangedAt).toBeInstanceOf(Date)
    expect(passwordChangedAt!.getMilliseconds()).toBe(0)
    // the admin's own session is another one's
    expect(response.cookies).toHaveLength(0)
  })

  it('should keep the session of an admin who sets their own password', async () => {
    const updateMock = mockUser({
      ...existingUser,
      id: 1,
      username: 'admin',
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/1',
      payload: { ...body, username: 'admin', password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const { passwordChangedAt } = updateMock.mock.calls[0][1]
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(app.jwt.verify(cookie!.value)).toMatchObject({
      userId: 1,
      username: 'admin',
      passwordChangedAt: passwordChangedAt!.getTime() / 1000,
    })
  })

  it.each([
    ['status', { status: UserStatus.BLOCKED }],
    ['permission group', { permissionGroupId: 1 }],
    ['password change flag', { mustChangePassword: true }],
    ['super user flag', { isSuper: true }],
  ])(
    'should refuse with userChanged when the %s changed since the form was loaded',
    async (_, change) => {
      const updateMock = mockUser({ ...existingUser, ...change })
      const app = await setupApp({ isSuper: true })

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: {
          ...body,
          loaded: {
            status: UserStatus.ACTIVE,
            permissionGroupId: 2,
            mustChangePassword: false,
            isSuper: false,
          },
        },
      })

      expect(response.statusCode).toBe(409)
      expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userChanged)
      expect(updateMock).not.toHaveBeenCalled()
    },
  )

  it('should run every edit under the name lock', async () => {
    mockUser(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: body,
    })

    expect(response.statusCode).toBe(200)
    expect(nameLockMock).toHaveBeenCalledOnce()
  })

  // two super users who take the flag from each other at once would leave none
  it('should not take the flag from the last super user', async () => {
    const updateMock = mockUser({ ...existingUser, isSuper: true })
    const countMock = vi
      .spyOn(UsersRepository.prototype, 'countSuperUsers')
      .mockResolvedValue(0)
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, isSuper: false },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('superUserChange')
    expect(countMock).toHaveBeenCalledWith(3)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should keep the flag of a super user when the body leaves it out', async () => {
    const updateMock = mockUser({ ...existingUser, isSuper: true })
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'renamed' },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock.mock.calls[0][1]).not.toHaveProperty('isSuper')
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(UsersRepository.prototype, 'findById')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/abc',
      payload: body,
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })

  describe('permissions beyond the own group', () => {
    it('should not let the requester edit a user whose group holds more', async () => {
      const updateMock = mockUser({
        ...existingUser,
        permissionGroupId: 3,
      })
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, password: 'taken-over', permissionGroupId: 3 },
      })

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe('permissionNotHeld')
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('should not let the requester move a user into a group that holds more', async () => {
      const updateMock = mockUser(existingUser)
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, permissionGroupId: 3 },
      })

      expect(response.statusCode).toBe(403)
      expect(updateMock).not.toHaveBeenCalled()
    })

    // group 2 holds profileUpdate, whose route isn't registered here
    it('should only count the permissions of existing routes', async () => {
      const updateMock = mockUser({
        ...existingUser,
        permissionGroupId: 1,
      })
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, permissionGroupId: 2 },
      })

      expect(response.statusCode).toBe(200)
      expect(updateMock).toHaveBeenCalled()
    })

    it('should let a super user move a user into any group', async () => {
      mockUser(existingUser)
      const app = await setupApp({ isSuper: true })

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, permissionGroupId: 3 },
      })

      expect(response.statusCode).toBe(200)
    })
  })

  it('should refuse a username another user has', async () => {
    mockUser(existingUser)
    vi.spyOn(UsersRepository.prototype, 'update').mockRejectedValue(
      Object.assign(new Error("Duplicate entry 'taken' for key 'username'"), {
        code: 'ER_DUP_ENTRY',
      }),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'taken' },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('usernameTaken')
  })

  it('should refuse a new username another user has as nickname', async () => {
    const updateMock = mockUser(existingUser)
    const takenMock = vi
      .spyOn(UsersRepository.prototype, 'isNameTaken')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'Nick' },
    })

    expect(takenMock).toHaveBeenCalledWith('Nick', 3)
    expect(nameLockMock).toHaveBeenCalledOnce()
    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('usernameTaken')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should check and store a new username trimmed', async () => {
    const updateMock = mockUser(existingUser)
    const takenMock = vi
      .spyOn(UsersRepository.prototype, 'isNameTaken')
      .mockImplementation(async (name) => name === 'Max')
    const app = await setupApp()

    const taken = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: ' Max' },
    })
    const free = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: ' Moritz ' },
    })

    expect(takenMock).toHaveBeenNthCalledWith(1, 'Max', 3)
    expect(taken.statusCode).toBe(400)
    expect(taken.json<ErrorBody>().code).toBe('usernameTaken')
    expect(free.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledOnce()
    expect(updateMock).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ username: 'Moritz' }) as unknown,
    )
  })

  it('should not check a username that differs only by surrounding spaces', async () => {
    mockUser(existingUser)
    const takenMock = vi.spyOn(UsersRepository.prototype, 'isNameTaken')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: ' user1 ' },
    })

    expect(response.statusCode).toBe(200)
    expect(takenMock).not.toHaveBeenCalled()
  })

  it('should refuse a blank username', async () => {
    const updateMock = mockUser(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: '  ' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer a group removed meanwhile with not found', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    vi.spyOn(UsersRepository.prototype, 'update').mockRejectedValue(
      Object.assign(
        new Error(
          'Cannot add or update a child row: a foreign key constraint fails (`users_permissionGroupId_permissionGroups_id_fk`)',
        ),
        { code: 'ER_NO_REFERENCED_ROW_2' },
      ),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: body,
    })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupNotFound')
  })

  it('should not check a username that stays the same', async () => {
    mockUser(existingUser)
    const takenMock = vi.spyOn(UsersRepository.prototype, 'isNameTaken')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: body,
    })

    expect(response.statusCode).toBe(200)
    expect(takenMock).not.toHaveBeenCalled()
  })

  it('should refuse a new password shorter than 2 characters', async () => {
    const findByIdMock = vi.spyOn(UsersRepository.prototype, 'findById')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, password: 'a' },
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})
