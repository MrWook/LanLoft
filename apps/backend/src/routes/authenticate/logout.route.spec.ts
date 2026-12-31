import { describe, expect, it } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerJwt from '../../../tests/setup/registerJwt'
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
})
