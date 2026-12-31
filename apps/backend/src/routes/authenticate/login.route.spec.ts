import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcrypt'
import pluginRoutes from '@fastify/routes'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../db/repository/Users'
import PermissionsRepository from '../../db/repository/Permissions'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerJwt from '../../../tests/setup/registerJwt'
import registerRateLimit from '../../../tests/setup/registerRateLimit'
import { setSessionEpoch } from '../../fastify/plugins/authenticate/sessionEpoch'
import loginRoute from './login.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import type { LoginPayloadSchema } from '@repo/shared/src/api/authenticate/login.schema'

const setupApp = async ({
  frontend = 'http://localhost:2999',
  rateLimit = false,
} = {}) => {
  const app = await setupFastify()
  app.decorate('config', { ...createTestConfig(), APP_FRONTEND: frontend })
  if (rateLimit) {
    await registerRateLimit(app)
  }
  await registerJwt(app)
  await app.register(pluginRoutes)
  app.register(loginRoute)
  app.get(
    '/protected',
    { config: { name: 'protectedRoute', isPermissionNeeded: true } },
    async () => 'ok',
  )
  app.get(
    '/forbidden',
    { config: { name: 'forbiddenRoute', isPermissionNeeded: true } },
    async () => 'ok',
  )
  await app.ready()
  return app
}

let passwordHash: string
const createUser = (status = UserStatus.ACTIVE) => ({
  id: 5,
  username: 'user1',
  password: passwordHash,
  status,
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
})

describe('POST /authenticate/login', () => {
  beforeAll(async () => {
    passwordHash = await bcrypt.hash('secret', 4)
  })

  it('should set an auth cookie and return the permitted routes', async () => {
    const findByUsernameMock = vi
      .spyOn(UsersRepository.prototype, 'findByUsername')
      .mockResolvedValue(createUser())
    const findHeldRouteNamesMock = vi
      .spyOn(PermissionsRepository.prototype, 'findHeldRouteNames')
      .mockResolvedValue(['protectedRoute'])
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'user1', password: 'secret' },
    })

    expect(response.statusCode).toBe(200)
    expect(findByUsernameMock).toHaveBeenCalledWith('user1')
    expect(findHeldRouteNamesMock).toHaveBeenCalledWith(2)

    const payload = response.json<LoginPayloadSchema>()
    expect(payload.username).toBe('user1')
    expect(payload.userId).toBe(5)
    expect(payload.mustChangePassword).toBe(false)
    // '/forbidden' is left out as the group has no permission for it, '/login' as it is public
    expect(payload.permissions).toEqual(['protectedRoute'])
    const threeDays = 3 * 24 * 60 * 60 * 1000
    expect(new Date(payload.exp).getTime()).toBeCloseTo(
      Date.now() + threeDays,
      -5,
    )

    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(cookie).toMatchObject({ path: '/', httpOnly: true, sameSite: 'Lax' })
    // the frontend is served via plain http
    expect(cookie?.secure).toBeUndefined()
    const token = app.jwt.verify<Record<string, unknown>>(cookie!.value)
    expect(token).toMatchObject({
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
      passwordChangedAt: null,
      sub: 'user1',
    })
    expect(token).not.toHaveProperty('aud')
  })

  // the authentication compares it with the stored one, a later change ends the session
  it('should put the time of the last password change into the token', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue({
      ...createUser(),
      passwordChangedAt: new Date('2026-11-03T12:00:00Z'),
    })
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'user1', password: 'secret' },
    })

    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(app.jwt.verify(cookie!.value)).toMatchObject({
      passwordChangedAt: new Date('2026-11-03T12:00:00Z').getTime() / 1000,
    })
  })

  // the authentication compares it with the loaded one, a restore ends the session
  it('should put the session epoch into the token', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      createUser(),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    setSessionEpoch('current-epoch')
    const app = await setupApp()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/login',
        payload: { username: 'user1', password: 'secret' },
      })

      const cookie = response.cookies.find(
        (entry) => entry.name === 'authorization',
      )
      expect(app.jwt.verify(cookie!.value)).toMatchObject({
        sessionEpoch: 'current-epoch',
      })
    } finally {
      setSessionEpoch(null)
    }
  })

  // the frontend sends the user to the profile page with it
  it('should tell when the user has to change the password', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue({
      ...createUser(),
      mustChangePassword: true,
    })
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'user1', password: 'secret' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<LoginPayloadSchema>().mustChangePassword).toBe(true)
  })

  it('should only send the auth cookie via https when the frontend uses https', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      createUser(),
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp({ frontend: 'https://lan.example' })

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'user1', password: 'secret' },
    })

    expect(response.statusCode).toBe(200)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(cookie?.secure).toBe(true)
  })

  it('should look the user up by the trimmed name', async () => {
    const findByUsernameMock = vi
      .spyOn(UsersRepository.prototype, 'findByUsername')
      .mockResolvedValue(createUser())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: '  user1 ', password: 'secret' },
    })

    expect(response.statusCode).toBe(200)
    expect(findByUsernameMock).toHaveBeenCalledWith('user1')
  })

  it('should reject an unknown username', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      null,
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'nobody', password: 'secret' },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'Username or password wrong',
    )
    expect(response.cookies).toHaveLength(0)
  })

  it('should reject a wrong password', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      createUser(),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'user1', password: 'wrong' },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'Username or password wrong',
    )
    expect(response.cookies).toHaveLength(0)
  })

  it.each([
    [UserStatus.REGISTERED, 'The user is disabled'],
    [UserStatus.BLOCKED, 'Username or password wrong'],
    [UserStatus.DELETED, 'Username or password wrong'],
  ])(
    'should reject a %s user with valid credentials',
    async (status, message) => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(status),
      )
      const app = await setupApp()

      const response = await app.inject({
        method: 'POST',
        url: '/login',
        payload: { username: 'user1', password: 'secret' },
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().message).toBe(message)
      expect(response.cookies).toHaveLength(0)
    },
  )

  it('should compare the password of an unknown username as well', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      null,
    )
    const compareSpy = vi.spyOn(bcrypt, 'compare')
    const app = await setupApp()

    await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'nobody', password: 'secret' },
    })

    expect(compareSpy).toHaveBeenCalledWith('secret', expect.any(String))
  })

  describe('failed logins', () => {
    const login = (
      app: Awaited<ReturnType<typeof setupApp>>,
      { username = 'user1', password = 'wrong', ip = '10.0.0.1' } = {},
    ) =>
      app.inject({
        method: 'POST',
        url: '/login',
        payload: { username, password },
        remoteAddress: ip,
      })

    it('should refuse further tries of a username from an IP after 10 failures', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(),
      )
      const app = await setupApp()
      for (let attempt = 0; attempt < 10; attempt += 1) {
        expect((await login(app)).statusCode).toBe(400)
      }

      const locked = await login(app, { password: 'secret' })

      expect(locked.statusCode).toBe(429)
      expect(locked.json<ErrorBody>().code).toBe('tooManyRequests')
      expect(locked.cookies).toHaveLength(0)
    })

    it('should lift the lock once the password was changed after the first failure', async () => {
      const findByUsernameMock = vi
        .spyOn(UsersRepository.prototype, 'findByUsername')
        .mockResolvedValue(createUser())
      vi.spyOn(
        PermissionsRepository.prototype,
        'findHeldRouteNames',
      ).mockResolvedValue([])
      const app = await setupApp()
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await login(app)
      }
      // a change before the failures lifts nothing
      findByUsernameMock.mockResolvedValue({
        ...createUser(),
        passwordChangedAt: new Date(Date.now() - 60 * 60 * 1000),
      })
      expect((await login(app, { password: 'secret' })).statusCode).toBe(429)

      // the help desk resets the password
      findByUsernameMock.mockResolvedValue({
        ...createUser(),
        passwordChangedAt: new Date(Date.now() + 1),
      })

      expect((await login(app, { password: 'secret' })).statusCode).toBe(200)
    })

    it('should keep the lock to the IP and the user', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockImplementation(
        async (username) =>
          username === 'user2'
            ? { ...createUser(), id: 6, username: 'user2' }
            : createUser(),
      )
      vi.spyOn(
        PermissionsRepository.prototype,
        'findHeldRouteNames',
      ).mockResolvedValue([])
      const app = await setupApp()
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await login(app)
      }

      expect(
        (await login(app, { password: 'secret', ip: '10.0.0.2' })).statusCode,
      ).toBe(200)
      expect((await login(app, { username: 'user2' })).statusCode).toBe(400)
    })

    it('should not count a successful login', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(),
      )
      vi.spyOn(
        PermissionsRepository.prototype,
        'findHeldRouteNames',
      ).mockResolvedValue([])
      const app = await setupApp()
      for (let attempt = 0; attempt < 15; attempt += 1) {
        expect((await login(app, { password: 'secret' })).statusCode).toBe(200)
      }
    })

    it('should count every spelling the database takes for the same user', async () => {
      // the collation finds the user by case, accents and trailing spaces
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(),
      )
      const app = await setupApp()
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const spelling =
          attempt % 2 === 0 ? 'USER1' : `user1${' '.repeat(attempt)}`
        expect((await login(app, { username: spelling })).statusCode).toBe(400)
      }

      expect((await login(app, { username: 'üser1' })).statusCode).toBe(429)
    })

    it('should count the case and trailing spaces of an unknown name as one', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        null,
      )
      const app = await setupApp()
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const spelling =
          attempt % 2 === 0 ? 'NOBODY' : `nobody${' '.repeat(attempt)}`
        await login(app, { username: spelling })
      }

      expect((await login(app, { username: 'Nobody' })).statusCode).toBe(429)
    })

    it.each([
      ['an existing', createUser],
      ['an unknown', () => null],
    ])(
      'should lock another spelling of %s name alike, so the lock does not tell which names exist',
      async (_, findUser) => {
        vi.spyOn(
          UsersRepository.prototype,
          'findByUsername',
        ).mockImplementation(async () => findUser())
        const app = await setupApp()
        for (let attempt = 0; attempt < 10; attempt += 1) {
          await login(app)
        }

        const otherSpelling = await login(app, { username: 'Üser1 ' })

        expect(otherSpelling.statusCode).toBe(429)
      },
    )

    it('should count the leading spaces and zero-width characters of an unknown name as one', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        null,
      )
      const app = await setupApp()
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const spelling =
          attempt % 2 === 0
            ? `${' '.repeat(attempt + 1)}nobody`
            : `no\u200Bbody${'\u200D'.repeat(attempt)}`
        await login(app, { username: spelling })
      }

      expect((await login(app, { username: 'nobody' })).statusCode).toBe(429)
    })

    it('should refuse the tries beyond 10 that are sent at once', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(),
      )
      const compareSpy = vi.spyOn(bcrypt, 'compare')
      const app = await setupApp()

      const responses = await Promise.all(
        Array.from({ length: 25 }, () => login(app)),
      )

      const statusCodes = responses.map((response) => response.statusCode)
      expect(statusCodes.filter((code) => code === 400)).toHaveLength(10)
      expect(statusCodes.filter((code) => code === 429)).toHaveLength(15)
      expect(compareSpy).toHaveBeenCalledTimes(10)
    })

    it('should refuse more than 60 logins a minute from one IP, successful ones too', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(),
      )
      vi.spyOn(
        PermissionsRepository.prototype,
        'findHeldRouteNames',
      ).mockResolvedValue([])
      const app = await setupApp({ rateLimit: true })
      for (let attempt = 0; attempt < 60; attempt += 1) {
        expect((await login(app, { password: 'secret' })).statusCode).toBe(200)
      }

      const refused = await login(app, { password: 'secret' })

      expect(refused.statusCode).toBe(429)
      expect(refused.json<ErrorBody>().code).toBe('tooManyRequests')
      // another IP is counted on its own
      expect(
        (await login(app, { password: 'secret', ip: '10.0.0.2' })).statusCode,
      ).toBe(200)
    })

    it('should not lock out a registered user who tries the right password', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(UserStatus.REGISTERED),
      )
      const app = await setupApp()
      for (let attempt = 0; attempt < 15; attempt += 1) {
        const response = await login(app, { password: 'secret' })
        expect(response.json<ErrorBody>().code).toBe('userDisabled')
      }
    })

    it('should keep counting the failures of a disabled user', async () => {
      vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
        createUser(UserStatus.BLOCKED),
      )
      const app = await setupApp()
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await login(app)
      }

      expect((await login(app, { password: 'secret' })).statusCode).toBe(429)
    })
  })

  it('should reject a request without password', async () => {
    const findByUsernameMock = vi.spyOn(
      UsersRepository.prototype,
      'findByUsername',
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'user1' },
    })

    expect(response.statusCode).toBe(400)
    expect(findByUsernameMock).not.toHaveBeenCalled()
  })
})
