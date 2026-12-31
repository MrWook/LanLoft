import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import pluginRoutes from '@fastify/routes'
import UsersRepository from '../../db/repository/Users'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerRateLimit from '../../../tests/setup/registerRateLimit'
import registerJwt from '../../../tests/setup/registerJwt'
import deleteRoute from './delete.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user; the x-user-id header picks
// another user than 5
const setupApp = async ({ isLoggedIn = true } = {}) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await registerRateLimit(app)
  await app.register(pluginRoutes)
  app.addHook('onRequest', async (request) => {
    request.user = isLoggedIn
      ? {
          userId: Number(request.headers['x-user-id'] ?? 5),
          username: 'user1',
          permissionGroupId: 2,
          isSuper: false,
          exp: new Date(),
        }
      : null
  })
  app.register(deleteRoute)
  await app.ready()
  return app
}

let passwordHash: string
const storedUser = () => ({
  id: 5,
  username: 'user1',
  password: passwordHash,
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
})

const deleteProfile = (
  app: Awaited<ReturnType<typeof setupApp>>,
  password = 'old-secret',
  headers: Record<string, string> = {},
) => app.inject({ method: 'DELETE', url: '/', payload: { password }, headers })

describe('DELETE /profile', () => {
  beforeAll(async () => {
    passwordHash = await bcrypt.hash('old-secret', 4)
  })

  it('should remove the user and clear the session cookie', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const removeMock = vi
      .spyOn(UsersRepository.prototype, 'remove')
      .mockResolvedValue('removed')
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(5)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(cookie).toMatchObject({
      value: '',
      maxAge: 1,
      path: '/',
      httpOnly: true,
    })
  })

  it('should refuse a wrong password and remove nothing', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')
    removeMock.mockClear()
    const app = await setupApp()

    const response = await deleteProfile(app, 'guessed')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('currentPasswordInvalid')
    expect(removeMock).not.toHaveBeenCalled()
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it.each([
    ['hasBalance', 'accountHasBalance'],
    ['hasFoodRunShare', 'accountHasFoodRunShare'],
    ['hasLentPost', 'accountHasLentPost'],
  ] as const)(
    'should answer %s with %s and keep the session',
    async (result, code) => {
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
        storedUser(),
      )
      vi.spyOn(UsersRepository.prototype, 'remove').mockResolvedValue(result)
      const app = await setupApp()

      const response = await deleteProfile(app)

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
      expect(response.headers['set-cookie']).toBeUndefined()
    },
  )

  it('should refuse a super user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'remove').mockResolvedValue('superUser')
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.json<ErrorBody>().code).toBe('superUserDelete')
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  // the same account deleted in a second tab: the session check or the remove finds nobody
  it('should answer userNotFound when the remove finds nobody', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'remove').mockResolvedValue('notFound')
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.json<ErrorBody>().code).toBe('userNotFound')
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('should answer userNotFound when the user is gone before the remove', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')
    removeMock.mockClear()
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.json<ErrorBody>().code).toBe('userNotFound')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should refuse a request without a password', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/',
      payload: {},
    })

    expect(response.statusCode).toBe(400)
  })

  it('should refuse a request without a user', async () => {
    const app = await setupApp({ isLoggedIn: false })

    const response = await deleteProfile(app)

    expect(response.statusCode).toBe(401)
  })

  it('should refuse more than 5 tries a minute of one user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const app = await setupApp()

    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await deleteProfile(app, 'guessed')).statusCode).toBe(400)
    }
    const refused = await deleteProfile(app, 'guessed')
    const otherUser = await deleteProfile(app, 'guessed', { 'x-user-id': '6' })

    expect(refused.statusCode).toBe(429)
    expect(otherUser.statusCode).toBe(400)
  })

  it('should opt out of the audit log and send the topics of the admin delete', async () => {
    const app = await setupApp()

    const route = app.routes
      .get('/')!
      .find((options) => [options.method].flat().includes('DELETE'))

    expect(route!.config).toMatchObject({
      isPermissionNeeded: true,
      name: 'profileDelete',
      audit: false,
      liveUpdateTopics: expect.arrayContaining([
        LiveUpdateTopic.USERS,
        LiveUpdateTopic.ATTENDEES,
        LiveUpdateTopic.SEATING,
        LiveUpdateTopic.FEEDBACK,
      ]) as unknown,
    })
  })
})
