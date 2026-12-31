import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import mockNameLock from '../../../../tests/users/mockNameLock'
import bcrypt from 'bcrypt'
import pluginRoutes from '@fastify/routes'
import type { RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  PASSWORD_MAX_LENGTH,
  type CreateUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/createUser.schema'
import UsersRepository from '../../../db/repository/Users'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import createUserRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async ({ isSuper = true } = {}) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 1,
      username: 'staff',
      permissionGroupId: 1,
      isSuper,
      exp: new Date(),
    }
  })
  await app.register(pluginRoutes)
  app.register(createUserRoute, { prefix: '/create' })
  app.put(
    '/users',
    { config: { name: 'usersEdit', isPermissionNeeded: true } },
    async () => 'ok',
  )
  await app.ready()
  return app
}

const newUser = {
  username: 'newUser',
  password: 'secret-password',
  status: UserStatus.ACTIVE,
  permissionGroupId: 2,
  mustChangePassword: true,
}

describe('POST /admin/users/create', () => {
  let nameLockMock: ReturnType<typeof mockNameLock>

  beforeEach(() => {
    vi.spyOn(UsersRepository.prototype, 'isNameTaken').mockResolvedValue(false)
    nameLockMock = mockNameLock()
  })

  it('should publish the attendees topic', async () => {
    const app = await setupFastify()
    const configs: RouteOptions['config'][] = []
    app.addHook('onRoute', ({ config }) => {
      configs.push(config)
    })
    await app.register(createUserRoute, { prefix: '/create' })

    expect(configs).toEqual([
      {
        name: 'usersCreate',
        isPermissionNeeded: true,
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
      },
    ])
  })

  it('should refuse a username another user has as nickname', async () => {
    const takenMock = vi
      .spyOn(UsersRepository.prototype, 'isNameTaken')
      .mockResolvedValue(true)
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: newUser,
    })

    expect(takenMock).toHaveBeenCalledWith('newUser')
    expect(nameLockMock).toHaveBeenCalledOnce()
    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('usernameTaken')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should check and store the username trimmed', async () => {
    const takenMock = vi
      .spyOn(UsersRepository.prototype, 'isNameTaken')
      .mockImplementation(async (name) => name === 'Max')
    const createMock = vi
      .spyOn(UsersRepository.prototype, 'create')
      .mockRejectedValue(new Error('stop after the insert'))
    const app = await setupApp()

    const taken = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ...newUser, username: ' Max' },
    })
    await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ...newUser, username: ' Moritz ' },
    })

    expect(takenMock).toHaveBeenNthCalledWith(1, 'Max')
    expect(taken.statusCode).toBe(400)
    expect(taken.json<ErrorBody>().code).toBe('usernameTaken')
    expect(createMock).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'Moritz' }) as unknown,
    )
  })

  it('should refuse a blank username', async () => {
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ...newUser, username: ' ' },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should store a hashed password and only the fields of the form', async () => {
    const createMock = vi
      .spyOn(UsersRepository.prototype, 'create')
      .mockImplementation(async (data) => ({
        id: 3,
        username: data.username,
        password: data.password,
        status: data.status,
        isSuper: data.isSuper,
        mustChangePassword: data.mustChangePassword ?? false,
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
        permissionGroupId: data.permissionGroupId,
      }))
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: {
        ...newUser,
        nickname: 'squatter',
        paidAt: '2026-01-01T00:00:00.000Z',
        checkedInAt: '2026-01-01T00:00:00.000Z',
        passwordChangedAt: 1,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: 3,
      username: 'newUser',
      status: UserStatus.ACTIVE,
      isSuper: false,
      permissionGroupId: 2,
      mustChangePassword: true,
    })
    const storedUser = createMock.mock.calls[0][0]
    expect(storedUser).toMatchObject({
      username: 'newUser',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: true,
    })
    expect(Object.keys(storedUser).sort()).toEqual([
      'isSuper',
      'mustChangePassword',
      'password',
      'permissionGroupId',
      'status',
      'username',
    ])
    expect(storedUser.password).not.toBe('secret-password')
    expect(await bcrypt.compare('secret-password', storedUser.password)).toBe(
      true,
    )
    expect(response.json()).not.toHaveProperty('password')
  })

  it('should create a user who keeps the password the admin chose', async () => {
    const createMock = vi
      .spyOn(UsersRepository.prototype, 'create')
      .mockImplementation(async (data) => ({
        id: 3,
        username: data.username,
        password: data.password,
        status: data.status,
        isSuper: data.isSuper,
        mustChangePassword: data.mustChangePassword ?? false,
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
        permissionGroupId: data.permissionGroupId,
      }))
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ...newUser, mustChangePassword: false },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<CreateUserPayloadSchema>().mustChangePassword).toBe(
      false,
    )
    expect(createMock.mock.calls[0][0].mustChangePassword).toBe(false)
  })

  it('should reject a password longer than bcrypt can handle', async () => {
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: {
        username: 'newUser',
        password: 'a'.repeat(PASSWORD_MAX_LENGTH + 1),
        status: UserStatus.ACTIVE,
        permissionGroupId: 2,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject an unknown status', async () => {
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: {
        username: 'newUser',
        password: 'secret-password',
        status: 'superadmin',
        permissionGroupId: 2,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject a password shorter than 2 characters', async () => {
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ...newUser, password: 'a' },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should refuse a username another user has', async () => {
    vi.spyOn(UsersRepository.prototype, 'create').mockRejectedValue(
      Object.assign(new Error("Duplicate entry 'newUser' for key 'username'"), {
        code: 'ER_DUP_ENTRY',
      }),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: newUser,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('usernameTaken')
  })

  it('should answer a group removed meanwhile with not found', async () => {
    vi.spyOn(UsersRepository.prototype, 'create').mockRejectedValue(
      Object.assign(
        new Error(
          'Cannot add or update a child row: a foreign key constraint fails (`users_permissionGroupId_permissionGroups_id_fk`)',
        ),
        { code: 'ER_NO_REFERENCED_ROW_2' },
      ),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: newUser,
    })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupNotFound')
  })

  it('should not let the requester create a user of a group that holds more than their own', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockImplementation(async (groupId) =>
      groupId === 1 ? ['usersCreate'] : ['usersCreate', 'usersEdit'],
    )
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp({ isSuper: false })

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: newUser,
    })

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('permissionNotHeld')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should let a super user create a super user', async () => {
    const createMock = vi
      .spyOn(UsersRepository.prototype, 'create')
      .mockImplementation(async (data) => ({ ...data, id: 3 }) as never)
    const app = await setupApp({ isSuper: true })

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ...newUser, isSuper: true },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock.mock.calls[0][0]).toMatchObject({ isSuper: true })
  })

  it('should not let anyone else create a super user', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue(['usersCreate'])
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp({ isSuper: false })

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ...newUser, isSuper: true },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('superUserChange')
    expect(createMock).not.toHaveBeenCalled()
  })
})
