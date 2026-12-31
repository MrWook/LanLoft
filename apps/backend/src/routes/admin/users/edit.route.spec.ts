import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import mockNameLock from '../../../../tests/users/mockNameLock'
import bcrypt from 'bcrypt'
import pluginRoutes from '@fastify/routes'
import type { RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import editUserRoute from './edit.route'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async ({ isSuper = false } = {}) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 1,
      username: 'admin',
      permissionGroupId: 1,
      isSuper,
      exp: new Date(),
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
    vi.spyOn(UsersRepository.prototype, 'isNameTaken').mockResolvedValue(false)
    nameLockMock = mockNameLock()
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockImplementation(async (groupId) => groupPermissions[groupId])
  })

  it('should publish the attendees topic', async () => {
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
          LiveUpdateTopic.PERMISSIONS,
        ],
      },
    ])
  })

  it('should hash a new password before storing it', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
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
    expect(await bcrypt.compare('new-secret', storedUser.password!)).toBe(true)
  })

  // whoever knew the old password, e.g. on a computer left logged in, is logged out
  it('should end the sessions of the user with a new password', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      id: 1,
      username: 'admin',
    })
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      status: UserStatus.REGISTERED,
    })
    vi.spyOn(UsersRepository.prototype, 'update').mockResolvedValue(null)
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
    expect(response.json().code).toBe(ErrorCodes.userNotFound)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should tell a registered user that they were activated', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      status: UserStatus.REGISTERED,
    })
    vi.spyOn(UsersRepository.prototype, 'update').mockResolvedValue(
      existingUser,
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
      {},
      1,
    )
  })

  it.each([
    ['an active user is edited', UserStatus.ACTIVE, UserStatus.ACTIVE],
    ['a registered user is blocked', UserStatus.REGISTERED, UserStatus.BLOCKED],
    ['a blocked user is activated', UserStatus.BLOCKED, UserStatus.ACTIVE],
  ])('should tell nobody when %s', async (_, before, after) => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      status: before,
    })
    vi.spyOn(UsersRepository.prototype, 'update').mockResolvedValue(
      existingUser,
    )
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, status: UserStatus.BLOCKED },
    })

    expect(response.statusCode).toBe(200)
    // without the time of a change, so the sessions of the user go on
    expect(updateMock).toHaveBeenCalledWith(3, {
      ...body,
      status: UserStatus.BLOCKED,
      password: 'existing-hash',
      isSuper: false,
    })
  })

  it.each([true, false])(
    'should store the password change flag as %s',
    async (mustChangePassword) => {
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
        ...existingUser,
        mustChangePassword: !mustChangePassword,
      })
      const updateMock = vi
        .spyOn(UsersRepository.prototype, 'update')
        .mockResolvedValue(existingUser)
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
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/99',
      payload: body,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe('The user could not be found')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['permission group', { permissionGroupId: 3 }],
    ['status', { status: UserStatus.BLOCKED }],
  ])('should not allow changing the %s of a super user', async (_, change) => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      isSuper: true,
    })
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, ...change },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe(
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
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
        ...existingUser,
        isSuper: true,
      })
      const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
      const app = await setupApp({ isSuper: false })

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, ...change },
      })

      expect(response.statusCode).toBe(400)
      expect(response.json().message).toBe(
        'Cannot change specific superuser data',
      )
      expect(updateMock).not.toHaveBeenCalled()
    },
  )

  it('should store only the fields of the form', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: {
        ...body,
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
      'isSuper',
      'mustChangePassword',
      'password',
      'permissionGroupId',
      'status',
      'username',
    ])
    expect(storedUser.isSuper).toBe(false)
  })

  it('should not let a non-super user make a user a super user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp({ isSuper: false })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, isSuper: true },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('superUserChange')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should let a super user make a user a super user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      isSuper: true,
    })
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      id: 1,
      isSuper: true,
    })
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/1',
      payload: { ...body, isSuper: false },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('superUserChange')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should allow a super user to change the credentials of a super user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      isSuper: true,
    })
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'renamed', password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const [, storedUser] = updateMock.mock.calls[0]
    expect(storedUser).toMatchObject({ username: 'renamed' })
    expect(await bcrypt.compare('new-secret', storedUser.password!)).toBe(true)
  })

  // whoever knew the old password, e.g. on a computer left logged in, is logged out
  it('should end the sessions of the user with a new password', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      id: 1,
      username: 'admin',
    })
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(existingUser)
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
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
        ...existingUser,
        permissionGroupId: 3,
      })
      const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/edit/3',
        payload: { ...body, password: 'taken-over', permissionGroupId: 3 },
      })

      expect(response.statusCode).toBe(403)
      expect(response.json().code).toBe('permissionNotHeld')
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('should not let the requester move a user into a group that holds more', async () => {
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
        existingUser,
      )
      const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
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
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
        ...existingUser,
        permissionGroupId: 1,
      })
      const updateMock = vi
        .spyOn(UsersRepository.prototype, 'update')
        .mockResolvedValue(existingUser)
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
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
        existingUser,
      )
      vi.spyOn(UsersRepository.prototype, 'update').mockResolvedValue(
        existingUser,
      )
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
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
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
    expect(response.json().code).toBe('usernameTaken')
  })

  it('should refuse a new username another user has as nickname', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const takenMock = vi
      .spyOn(UsersRepository.prototype, 'isNameTaken')
      .mockResolvedValue(true)
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'Nick' },
    })

    expect(takenMock).toHaveBeenCalledWith('Nick', 3)
    expect(nameLockMock).toHaveBeenCalledOnce()
    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('usernameTaken')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should not check a username that stays the same', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const takenMock = vi.spyOn(UsersRepository.prototype, 'isNameTaken')
    vi.spyOn(UsersRepository.prototype, 'update').mockResolvedValue(
      existingUser,
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: body,
    })

    expect(response.statusCode).toBe(200)
    expect(takenMock).not.toHaveBeenCalled()
    expect(nameLockMock).not.toHaveBeenCalled()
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
