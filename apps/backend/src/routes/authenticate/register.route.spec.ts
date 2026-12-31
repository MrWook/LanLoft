import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import mockNameLock from '../../../tests/users/mockNameLock'
import bcrypt from 'bcrypt'
import pluginRoutes from '@fastify/routes'
import type { RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../db/repository/Users'
import SettingsRepository from '../../db/repository/Settings'
import PermissionGroupsRepository from '../../db/repository/PermissionGroups'
import PermissionsRepository from '../../db/repository/Permissions'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerJwt from '../../../tests/setup/registerJwt'
import registerRateLimit from '../../../tests/setup/registerRateLimit'
import registerRoute from './register.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await registerRateLimit(app)
  await app.register(pluginRoutes)
  app.register(registerRoute)
  await app.ready()
  return app
}

const mockSettings = (settings: Record<string, string | null>) =>
  vi
    .spyOn(SettingsRepository.prototype, 'findValue')
    .mockImplementation(async (name) => settings[name] ?? null)

const mockGroup = () =>
  vi
    .spyOn(PermissionGroupsRepository.prototype, 'findByName')
    .mockResolvedValue({
      id: 2,
      name: 'user',
    })

const mockCreate = () =>
  vi
    .spyOn(UsersRepository.prototype, 'create')
    .mockImplementation(async (data) => ({
      id: 7,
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

const register = async (
  app: Awaited<ReturnType<typeof setupApp>>,
  payload: Record<string, unknown> = { username: 'newbie', password: 'secret' },
) => await app.inject({ method: 'POST', url: '/register', payload })

describe('POST /authenticate/register', () => {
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
    await app.register(registerRoute)

    expect(configs).toEqual([
      expect.objectContaining({
        name: 'register',
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
      }),
    ])
  })

  it('should refuse a username another user has as nickname, whatever the case', async () => {
    mockSettings({ selfRegistration: 'true' })
    mockGroup()
    const takenMock = vi
      .spyOn(UsersRepository.prototype, 'isNameTaken')
      .mockResolvedValue(true)
    const createMock = mockCreate()
    const app = await setupApp()

    const response = await register(app, {
      username: 'NICK',
      password: 'secret',
    })

    expect(takenMock).toHaveBeenCalledWith('NICK')
    expect(nameLockMock).toHaveBeenCalledOnce()
    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('usernameTaken')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should check and store the username trimmed, so a leading space passes for no one else', async () => {
    mockSettings({ selfRegistration: 'true', selfRegistrationApproval: 'true' })
    mockGroup()
    const takenMock = vi
      .spyOn(UsersRepository.prototype, 'isNameTaken')
      .mockImplementation(async (name) => name === 'Max')
    const createMock = mockCreate()
    const app = await setupApp()

    const taken = await register(app, { username: ' Max ', password: 'secret' })
    const free = await register(app, {
      username: ' Moritz',
      password: 'secret',
    })

    expect(takenMock).toHaveBeenNthCalledWith(1, 'Max')
    expect(taken.statusCode).toBe(400)
    expect(taken.json<ErrorBody>().code).toBe('usernameTaken')
    expect(free.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'Moritz' }) as unknown,
    )
  })

  it.each([[' '], ['\t\n'], ['Ma\u200Bx'], ['\u202EMax'], ['Max\u0007']])(
    'should refuse a blank or invisibly marked username (%j)',
    async (username) => {
      mockSettings({ selfRegistration: 'true' })
      mockGroup()
      const createMock = mockCreate()
      const app = await setupApp()

      const response = await register(app, { username, password: 'secret' })

      expect(response.statusCode).toBe(400)
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  it.each([['false'], [null]])(
    'should refuse while signing up is turned off (%s)',
    async (selfRegistration) => {
      mockSettings({ selfRegistration })
      const createMock = mockCreate()
      const app = await setupApp()

      const response = await register(app)

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe('registrationClosed')
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  it.each([['true'], [null]])(
    'should create a registered attendee without a session while the approval is %s',
    async (selfRegistrationApproval) => {
      mockSettings({ selfRegistration: 'true', selfRegistrationApproval })
      mockGroup()
      const createMock = mockCreate()
      const app = await setupApp()

      const response = await register(app, {
        username: 'newbie',
        password: 'secret',
        // the client can't choose these
        status: UserStatus.ACTIVE,
        isSuper: true,
        permissionGroupId: 1,
      })

      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({ status: UserStatus.REGISTERED })
      expect(response.cookies).toHaveLength(0)
      const storedUser = createMock.mock.calls[0][0]
      expect(storedUser).toMatchObject({
        username: 'newbie',
        status: UserStatus.REGISTERED,
        isSuper: false,
        mustChangePassword: false,
        permissionGroupId: 2,
      })
      expect(storedUser.password).not.toBe('secret')
      expect(await bcrypt.compare('secret', storedUser.password)).toBe(true)
    },
  )

  it('should create an active attendee and log them in without the approval', async () => {
    mockSettings({
      selfRegistration: 'true',
      selfRegistrationApproval: 'false',
    })
    mockGroup()
    const createMock = mockCreate()
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])
    const app = await setupApp()

    const response = await register(app)

    expect(response.statusCode).toBe(200)
    expect(createMock.mock.calls[0][0].status).toBe(UserStatus.ACTIVE)
    expect(response.json()).toMatchObject({
      status: UserStatus.ACTIVE,
      session: {
        username: 'newbie',
        userId: 7,
        mustChangePassword: false,
        permissions: [],
      },
    })
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(app.jwt.verify(cookie!.value)).toMatchObject({
      userId: 7,
      username: 'newbie',
      permissionGroupId: 2,
      isSuper: false,
    })
  })

  it('should answer usernameTaken for a taken name', async () => {
    mockSettings({ selfRegistration: 'true' })
    mockGroup()
    vi.spyOn(UsersRepository.prototype, 'create').mockRejectedValue(
      Object.assign(new Error("Duplicate entry 'newbie' for key 'username'"), {
        code: 'ER_DUP_ENTRY',
      }),
    )
    const app = await setupApp()

    const response = await register(app)

    expect(response.json<ErrorBody>().code).toBe('usernameTaken')
  })

  it.each([
    [{ username: '', password: 'secret' }],
    [{ username: 'newbie', password: 'x' }],
    [{ username: 'newbie' }],
  ])('should reject the invalid body %o', async (payload) => {
    mockSettings({ selfRegistration: 'true' })
    const createMock = mockCreate()
    const app = await setupApp()

    const response = await register(app, payload)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should limit the sign-ups of one visitor', async () => {
    mockSettings({ selfRegistration: 'false' })
    const app = await setupApp()

    for (let i = 0; i < 60; i++) {
      await register(app)
    }
    const refused = await register(app)

    expect(refused.statusCode).toBe(429)
    expect(refused.json<ErrorBody>().code).toBe('tooManyRequests')
  })
})
