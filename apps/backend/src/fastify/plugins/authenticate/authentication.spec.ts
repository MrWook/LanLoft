import { describe, expect, it, vi } from 'vitest'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import authenticationPlugin from './authentication'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await app.register(authenticationPlugin)

  app.get(
    '/public',
    { config: { name: 'publicRoute', isPermissionNeeded: false } },
    async () => ({ ok: true }),
  )
  app.get(
    '/protected',
    { config: { name: 'protectedRoute', isPermissionNeeded: true } },
    async () => ({ ok: true }),
  )
  await app.ready()
  return app
}

const signToken = (
  app: Awaited<ReturnType<typeof setupApp>>,
  isSuper = false,
) =>
  app.jwt.sign({
    userId: 1,
    username: 'user1',
    permissionGroupId: 2,
    isSuper,
  })

describe('authentication plugin', () => {
  it('should let anyone access routes without permission requirement', async () => {
    const findRoutePermissionMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/public' })

    expect(response.statusCode).toBe(200)
    expect(findRoutePermissionMock).not.toHaveBeenCalled()
  })

  it('should reject protected routes without a token', async () => {
    const findRoutePermissionMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/protected' })

    expect(response.statusCode).toBe(401)
    expect(findRoutePermissionMock).not.toHaveBeenCalled()
  })

  it('should reject protected routes with a token signed by another secret', async () => {
    const app = await setupApp()
    const otherApp = await setupFastify()
    otherApp.decorate('config', {
      ...createTestConfig(),
      APP_JWT_SECRET: 'other-secret',
    })
    await registerJwt(otherApp)
    const forgedToken = otherApp.jwt.sign({
      userId: 1,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: true,
    })

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: forgedToken },
    })

    expect(response.statusCode).toBe(401)
  })

  it('should allow protected routes when the group has the permission', async () => {
    const findRoutePermissionMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 1,
        routeName: 'protectedRoute',
        permissionGroupId: 2,
      })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: signToken(app) },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ok: true })
    expect(findRoutePermissionMock).toHaveBeenCalledWith(2, 'protectedRoute')
  })

  it('should deny protected routes when the group lacks the permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: signToken(app) },
    })

    expect(response.statusCode).toBe(403)
    expect(response.json().message).toBe(
      'Your are not allowed to use this route',
    )
  })

  it('should allow super users without an explicit permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: signToken(app, true) },
    })

    expect(response.statusCode).toBe(200)
  })
})
