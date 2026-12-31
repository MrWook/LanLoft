import Fastify from 'fastify'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import pluginRoutes from '@fastify/routes'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import PermissionsRepository from '../../db/repository/Permissions'
import UsersRepository from '../../db/repository/Users'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerJwt from '../../../tests/setup/registerJwt'
import meRoute from './me.route'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await app.register(pluginRoutes)
  app.register(meRoute)
  app.get(
    '/protected',
    { config: { name: 'protectedRoute', isPermissionNeeded: true } },
    async () => 'ok',
  )
  await app.ready()
  return app
}

const userPayload = {
  userId: 5,
  username: 'user1',
  permissionGroupId: 2,
  isSuper: false,
}

describe('POST /authenticate/me', () => {
  beforeEach(() => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: null,
    })
  })

  it('should report a missing cookie as not logged in', async () => {
    const findHeldRouteNamesMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'POST', url: '/me' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      status: 'notLoggedIn',
      permissions: [],
    })
    expect(findHeldRouteNamesMock).not.toHaveBeenCalled()
  })

  it('should return the user and the permitted routes for a valid token', async () => {
    const findHeldRouteNamesMock = vi
      .spyOn(PermissionsRepository.prototype, 'findHeldRouteNames')
      .mockResolvedValue(['protectedRoute'])
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: {
        authorization: app.jwt.sign(userPayload, { expiresIn: '3d' }),
      },
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload).toMatchObject({
      status: 'loggedIn',
      username: 'user1',
      userId: 5,
      mustChangePassword: false,
    })
    expect(payload.permissions).toHaveLength(2)
    expect(payload.permissions).toEqual(
      expect.arrayContaining([
        { name: 'me', method: 'POST', isPermissionNeeded: false, url: '/me' },
        {
          name: 'protectedRoute',
          method: 'GET',
          isPermissionNeeded: true,
          url: '/protected',
        },
      ]),
    )
    expect(findHeldRouteNamesMock).toHaveBeenCalledWith(2)
  })

  // an admin may have renamed the user since the login, and the token keeps the name of then
  it('should answer the name of the user now, not the one in the token', async () => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      status: UserStatus.ACTIVE,
      username: 'renamed',
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: null,
    })
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: {
        authorization: app.jwt.sign(userPayload, { expiresIn: '3d' }),
      },
    })

    expect(response.json().username).toBe('renamed')
  })

  it('should report a token from before the last password change as invalid', async () => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: new Date('2026-11-03T12:00:00Z'),
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: {
        authorization: app.jwt.sign(userPayload, { expiresIn: '3d' }),
      },
    })

    expect(response.json()).toEqual({ status: 'invalid', permissions: [] })
  })

  // read from the database, as the password may have been changed or reset since the login
  it('should tell when the user has to change the password', async () => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: true,
      passwordChangedAt: null,
    })
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: {
        authorization: app.jwt.sign(userPayload, { expiresIn: '3d' }),
      },
    })

    expect(response.json()).toMatchObject({
      status: 'loggedIn',
      mustChangePassword: true,
    })
  })

  it('should return the token expiry as an ISO date like the login route', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp()
    // JWT expiry is in seconds since epoch
    const exp = Math.floor(Date.now() / 1000) + 60 * 60

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: { authorization: app.jwt.sign({ ...userPayload, exp }) },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().exp).toBe(new Date(exp * 1000).toISOString())
  })

  it.each([UserStatus.BLOCKED, UserStatus.DELETED])(
    'should report the token of a %s user as invalid',
    async (status) => {
      vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
        status,
        username: 'user1',
        permissionGroupId: 2,
        isSuper: false,
        mustChangePassword: false,
        passwordChangedAt: null,
      })
      const app = await setupApp()

      const response = await app.inject({
        method: 'POST',
        url: '/me',
        cookies: {
          authorization: app.jwt.sign(userPayload, { expiresIn: '3d' }),
        },
      })

      expect(response.json()).toEqual({ status: 'invalid', permissions: [] })
    },
  )

  it('should return the permissions of the group the user is in now', async () => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 7,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: null,
    })
    const findHeldRouteNamesMock = vi
      .spyOn(PermissionsRepository.prototype, 'findHeldRouteNames')
      .mockResolvedValue([])
    const app = await setupApp()

    await app.inject({
      method: 'POST',
      url: '/me',
      cookies: {
        authorization: app.jwt.sign(userPayload, { expiresIn: '3d' }),
      },
    })

    expect(findHeldRouteNamesMock).toHaveBeenCalledWith(7)
  })

  it('should report an expired token as invalid', async () => {
    const app = await setupApp()
    const expiredToken = app.jwt.sign({
      ...userPayload,
      exp: Math.floor(Date.now() / 1000) - 60,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: { authorization: expiredToken },
    })

    expect(response.json()).toEqual({ status: 'invalid', permissions: [] })
  })

  it('should report a malformed token as invalid', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: { authorization: 'not-a-jwt' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ status: 'invalid', permissions: [] })
  })

  it('should report a token signed with another secret as invalid', async () => {
    const findHeldRouteNamesMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    )
    const app = await setupApp()
    const attackerApp = Fastify()
    attackerApp.decorate('config', {
      ...createTestConfig(),
      APP_JWT_SECRET: 'attacker-secret',
    })
    await registerJwt(attackerApp)
    await attackerApp.ready()
    const forgedToken = attackerApp.jwt.sign(
      { ...userPayload, isSuper: true },
      { expiresIn: '1h' },
    )

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: { authorization: forgedToken },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ status: 'invalid', permissions: [] })
    expect(findHeldRouteNamesMock).not.toHaveBeenCalled()
  })

  it('should report a token without expiry as invalid', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/me',
      cookies: { authorization: app.jwt.sign(userPayload) },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ status: 'invalid', permissions: [] })
  })
})
