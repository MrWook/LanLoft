import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import pluginRoutes from '@fastify/routes'
import PermissionsRepository from '../../db/repository/Permissions'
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
  it('should report a missing cookie as not logged in', async () => {
    const findByGroupIdMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findByGroupId',
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'POST', url: '/me' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      status: 'notLoggedIn',
      permissions: [],
    })
    expect(findByGroupIdMock).not.toHaveBeenCalled()
  })

  it('should return the user and the permitted routes for a valid token', async () => {
    const findByGroupIdMock = vi
      .spyOn(PermissionsRepository.prototype, 'findByGroupId')
      .mockResolvedValue([
        { id: 1, routeName: 'protectedRoute', permissionGroupId: 2 },
      ])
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
    expect(findByGroupIdMock).toHaveBeenCalledWith(2)
  })

  it('should return the token expiry as an ISO date like the login route', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findByGroupId',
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
    const findByGroupIdMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findByGroupId',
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
    expect(findByGroupIdMock).not.toHaveBeenCalled()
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
