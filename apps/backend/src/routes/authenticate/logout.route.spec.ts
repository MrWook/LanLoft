import { describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerJwt from '../../../tests/setup/registerJwt'
import LiveUpdatesService from '../../services/LiveUpdates'
import { readAudit } from '../../services/auditLog/auditContext'
import logoutRoute from './logout.route'

describe('POST /authenticate/logout', () => {
  it('expires the auth cookie', async () => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    await registerJwt(app)
    app.register(logoutRoute)

    const response = await app.inject({
      method: 'POST',
      url: '/logout',
      cookies: { authorization: 'some-token' },
    })

    expect(response.statusCode).toBe(200)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(cookie).toMatchObject({
      value: '',
      maxAge: 1,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    })
  })

  it('expires a secure auth cookie when the frontend uses https', async () => {
    const app = await setupFastify()
    app.decorate('config', {
      ...createTestConfig(),
      APP_FRONTEND: 'https://lan.example',
    })
    await registerJwt(app)
    app.register(logoutRoute)

    const response = await app.inject({ method: 'POST', url: '/logout' })

    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(cookie).toMatchObject({ value: '', secure: true })
  })

  it('closes the sockets of the user', async () => {
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.decorate('liveUpdates', new LiveUpdatesService())
    await registerJwt(app)
    app.register(logoutRoute)
    const token = app.jwt.sign({
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/logout',
      cookies: { authorization: token },
    })

    expect(response.statusCode).toBe(200)
    expect(closeUser).toHaveBeenCalledWith(5)
  })

  it('closes no socket when the token is not valid', async () => {
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.decorate('liveUpdates', new LiveUpdatesService())
    await registerJwt(app)
    app.register(logoutRoute)

    const response = await app.inject({
      method: 'POST',
      url: '/logout',
      cookies: { authorization: 'some-token' },
    })

    expect(response.statusCode).toBe(200)
    expect(closeUser).not.toHaveBeenCalled()
  })

  it('ends the view', async () => {
    vi.spyOn(LiveUpdatesService.prototype, 'closeUser').mockReturnValue(
      undefined,
    )
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.decorate('liveUpdates', new LiveUpdatesService())
    await registerJwt(app)
    app.register(logoutRoute)
    const token = app.jwt.sign({
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: true,
      viewAsGroupId: 7,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/logout',
      cookies: { authorization: token },
    })

    // the cookie with the view in it is cleared, so a new login starts without one
    expect(response.statusCode).toBe(200)
    expect(
      response.cookies.find((entry) => entry.name === 'authorization'),
    ).toMatchObject({ value: '', maxAge: 1 })
  })

  it('audits the end of the view', async () => {
    vi.spyOn(LiveUpdatesService.prototype, 'closeUser').mockReturnValue(
      undefined,
    )
    const audits: ReturnType<typeof readAudit>[] = []
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.decorate('liveUpdates', new LiveUpdatesService())
    await registerJwt(app)
    app.addHook('onResponse', async (request) => {
      audits.push(readAudit(request))
    })
    app.register(logoutRoute)
    const token = app.jwt.sign({
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: true,
      viewAsGroupId: 7,
    })

    await app.inject({
      method: 'POST',
      url: '/logout',
      cookies: { authorization: token },
    })

    expect(audits[0]).toMatchObject({
      isForced: true,
      viewAsGroupId: 7,
      change: { action: 'viewAsEnd' },
    })
  })

  it('audits nothing without a view', async () => {
    vi.spyOn(LiveUpdatesService.prototype, 'closeUser').mockReturnValue(
      undefined,
    )
    const audits: ReturnType<typeof readAudit>[] = []
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.decorate('liveUpdates', new LiveUpdatesService())
    await registerJwt(app)
    app.addHook('onResponse', async (request) => {
      audits.push(readAudit(request))
    })
    app.register(logoutRoute)
    const token = app.jwt.sign({
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
    })

    await app.inject({
      method: 'POST',
      url: '/logout',
      cookies: { authorization: token },
    })

    expect(audits[0]).toBeUndefined()
  })
})
