import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import pluginRoutes from '@fastify/routes'
import UsersRepository from '../../db/repository/Users'
import HelpDeskTicketsRepository from '../../db/repository/HelpDeskTickets'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerRateLimit from '../../../tests/setup/registerRateLimit'
import registerJwt from '../../../tests/setup/registerJwt'
import LiveUpdatesService from '../../services/LiveUpdates'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'
import type { Executor } from '../../db/repository/chat/ChatConversations'
import deleteRoute from './delete.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user; the x-user-id header picks
// another user than 5
// The files the route deletes once the account is gone
const removeFile = vi.fn<(storedPath: string) => Promise<void>>()

const setupApp = async ({ isLoggedIn = true } = {}) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await registerRateLimit(app)
  app.decorate('liveUpdates', new LiveUpdatesService())
  app.decorate('removeFile', removeFile)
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

const deleteProfile = (
  app: Awaited<ReturnType<typeof setupApp>>,
  password = 'old-secret',
  headers: Record<string, string> = {},
) => app.inject({ method: 'DELETE', url: '/', payload: { password }, headers })

// The mocked remove hands this to the chat removal, which is mocked too and never uses it
const transactionStandIn: Executor = {
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}

describe('DELETE /profile', () => {
  beforeAll(async () => {
    passwordHash = await bcrypt.hash('old-secret', 4)
  })

  beforeEach(() => {
    removeFile.mockReset()
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'removeImageFilesOfUser',
    ).mockResolvedValue([])
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findMembershipsOfUser',
    ).mockResolvedValue([])
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'removeOfUser',
    ).mockResolvedValue([])
  })

  it('removes the pictures of a deleted asker', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const removeImages = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'removeImageFilesOfUser')
      .mockResolvedValue(['/.private/help-desk/a.png'])
    vi.spyOn(UsersRepository.prototype, 'remove').mockImplementation(
      async (_id, _check, beforeDelete) => {
        await beforeDelete?.(transactionStandIn)
        return 'removed'
      },
    )
    removeFile.mockResolvedValue(undefined)
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.statusCode).toBe(200)
    expect(removeImages).toHaveBeenCalledWith(5, transactionStandIn)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith(
      '/.private/help-desk/a.png',
    )
  })

  it('keeps the pictures when the delete is refused', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'removeImageFilesOfUser',
    ).mockResolvedValue(['/.private/help-desk/a.png'])
    vi.spyOn(UsersRepository.prototype, 'remove').mockImplementation(
      async (_id, _check, beforeDelete) => {
        await beforeDelete?.(transactionStandIn)
        return 'hasBalance'
      },
    )
    const app = await setupApp()

    await deleteProfile(app)

    expect(removeFile).not.toHaveBeenCalled()
  })

  it('closes the sockets of the user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'remove').mockResolvedValue('removed')
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.statusCode).toBe(200)
    expect(closeUser).toHaveBeenCalledWith(5)
  })

  it('closes no socket when the delete is refused', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'remove').mockResolvedValue(
      'hasBalance',
    )
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.statusCode).toBe(400)
    expect(closeUser).not.toHaveBeenCalled()
  })

  it('removes the chat of the user and announces the changed conversations', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'remove').mockImplementation(
      async (_id, _check, beforeDelete) => {
        await beforeDelete?.(transactionStandIn)
        return 'removed'
      },
    )
    // 7 is a direct message, 8 a group the user owns, 9 a group they only belong to
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findMembershipsOfUser',
    ).mockResolvedValue([
      { conversationId: 7, memberIds: [5, 6] },
      { conversationId: 8, memberIds: [5, 6, 7] },
      { conversationId: 9, memberIds: [4, 5, 6] },
    ])
    const removeOfUser = vi
      .spyOn(ChatConversationsRepository.prototype, 'removeOfUser')
      .mockResolvedValue([7, 8])
    const sendToUsers = vi
      .spyOn(LiveUpdatesService.prototype, 'sendToUsers')
      .mockReturnValue(undefined)
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.statusCode).toBe(200)
    expect(removeOfUser).toHaveBeenCalledWith(5, transactionStandIn)
    expect(sendToUsers).toHaveBeenCalledTimes(3)
    expect(sendToUsers).toHaveBeenCalledWith([6], {
      kind: 'conversation.changed',
      conversationId: 7,
    })
    expect(sendToUsers).toHaveBeenCalledWith([6, 7], {
      kind: 'conversation.changed',
      conversationId: 8,
    })
    expect(sendToUsers).toHaveBeenCalledWith([4, 6], {
      kind: 'conversation.changed',
      conversationId: 9,
    })
  })

  it('keeps the chat and announces nothing when the delete is refused', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    vi.spyOn(UsersRepository.prototype, 'remove').mockResolvedValue(
      'hasBalance',
    )
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findMembershipsOfUser',
    ).mockResolvedValue([{ conversationId: 7, memberIds: [5, 6] }])
    const removeOfUser = vi.spyOn(
      ChatConversationsRepository.prototype,
      'removeOfUser',
    )
    const sendToUsers = vi.spyOn(LiveUpdatesService.prototype, 'sendToUsers')
    const app = await setupApp()

    const response = await deleteProfile(app)

    expect(response.statusCode).toBe(400)
    expect(removeOfUser).not.toHaveBeenCalled()
    expect(sendToUsers).not.toHaveBeenCalled()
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
    expect(removeMock).toHaveBeenCalledWith(5, undefined, expect.any(Function))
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
    ['hasChargedOrder', 'accountHasChargedOrder'],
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
