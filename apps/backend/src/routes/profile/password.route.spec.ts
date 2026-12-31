import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../db/repository/Users'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerRateLimit from '../../../tests/setup/registerRateLimit'
import registerJwt from '../../../tests/setup/registerJwt'
import LiveUpdatesService from '../../services/LiveUpdates'
import passwordRoute from './password.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user; the x-user-id header picks
// another user than 5
const setupApp = async ({ isLoggedIn = true, viewAsGroupId = 0 } = {}) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await registerRateLimit(app)
  app.decorate('liveUpdates', new LiveUpdatesService())
  app.addHook('onRequest', async (request) => {
    request.user = isLoggedIn
      ? {
          userId: Number(request.headers['x-user-id'] ?? 5),
          username: 'user1',
          permissionGroupId: 2,
          isSuper: false,
          exp: new Date(),
          ...(viewAsGroupId > 0 && {
            viewAs: {
              permissionGroupId: viewAsGroupId,
              name: 'crew',
              isViewerSuper: false,
            },
          }),
        }
      : null
  })
  app.register(passwordRoute)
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
  mustChangePassword: true,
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

const changePassword = (
  app: Awaited<ReturnType<typeof setupApp>>,
  payload = { currentPassword: 'old-secret', newPassword: 'new-secret' },
  headers: Record<string, string> = {},
) => app.inject({ method: 'PUT', url: '/password', payload, headers })

describe('PUT /profile/password', () => {
  beforeAll(async () => {
    passwordHash = await bcrypt.hash('old-secret', 4)
  })

  it('should store the hash of the new password and clear the flag', async () => {
    const findByIdMock = vi
      .spyOn(UsersRepository.prototype, 'findById')
      .mockResolvedValue(storedUser())
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(null)
    const app = await setupApp()

    const response = await changePassword(app)

    expect(response.statusCode).toBe(200)
    expect(findByIdMock).toHaveBeenCalledWith(5)
    const [id, stored] = updateMock.mock.calls[0]
    expect(id).toBe(5)
    expect(stored).toEqual({
      password: expect.any(String) as string,
      mustChangePassword: false,
      passwordChangedAt: expect.any(Date) as Date,
    })
    expect(await bcrypt.compare('new-secret', stored.password!)).toBe(true)
  })

  // the change ends the sessions from before it, the one that changed the password gets a token of after
  it('should log the user in again with the time of the change', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(null)
    const app = await setupApp()

    const response = await changePassword(app)

    expect(response.statusCode).toBe(200)
    const { passwordChangedAt } = updateMock.mock.calls[0][1]
    expect(passwordChangedAt!.getMilliseconds()).toBe(0)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(cookie).toMatchObject({ httpOnly: true, path: '/' })
    expect(app.jwt.verify(cookie!.value)).toMatchObject({
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
      passwordChangedAt: passwordChangedAt!.getTime() / 1000,
    })
  })

  it('should keep the view of the session', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'update').mockResolvedValue(null)
    const app = await setupApp({ viewAsGroupId: 7 })

    const response = await changePassword(app)

    expect(response.statusCode).toBe(200)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(app.jwt.verify(cookie!.value)).toMatchObject({ viewAsGroupId: 7 })
  })

  // the sockets would only notice on their next heartbeat that the sessions from before the change ended
  it('closes the sockets of the user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'update').mockResolvedValue(null)
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await changePassword(app)

    expect(response.statusCode).toBe(200)
    expect(closeUser).toHaveBeenCalledWith(5)
  })

  it('closes no socket when the current password is wrong', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await changePassword(app, {
      currentPassword: 'guessed',
      newPassword: 'new-secret',
    })

    expect(response.statusCode).toBe(400)
    expect(closeUser).not.toHaveBeenCalled()
  })

  it('should refuse a wrong current password', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await changePassword(app, {
      currentPassword: 'guessed',
      newPassword: 'new-secret',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('currentPasswordInvalid')
    expect(updateMock).not.toHaveBeenCalled()
    expect(response.cookies).toHaveLength(0)
  })

  it('should refuse to keep the current password', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await changePassword(app, {
      currentPassword: 'old-secret',
      newPassword: 'old-secret',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('passwordUnchanged')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should fail for a user that is gone', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await changePassword(app)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should refuse a request without the current password', async () => {
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/password',
      payload: { newPassword: 'new-secret' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should refuse a new password that is too short', async () => {
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await changePassword(app, {
      currentPassword: 'old-secret',
      newPassword: 's',
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should refuse a request without a user', async () => {
    const app = await setupApp({ isLoggedIn: false })

    const response = await changePassword(app)

    expect(response.statusCode).toBe(401)
  })

  it('should refuse more than 5 tries a minute of one user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const app = await setupApp()
    const wrongPassword = {
      currentPassword: 'guessed',
      newPassword: 'new-secret',
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await changePassword(app, wrongPassword)).statusCode).toBe(400)
    }
    const refused = await changePassword(app, wrongPassword)

    expect(refused.statusCode).toBe(429)
  })

  // e.g. the attendees behind the proxy of the party share one IP
  it('should count the tries of another user from the same IP apart', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const app = await setupApp()
    const wrongPassword = {
      currentPassword: 'guessed',
      newPassword: 'new-secret',
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      await changePassword(app, wrongPassword)
    }
    const otherUser = await changePassword(app, wrongPassword, {
      'x-user-id': '6',
    })

    expect(otherUser.statusCode).toBe(400)
  })
})
