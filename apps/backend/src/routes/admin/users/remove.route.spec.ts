import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import pluginRoutes from '@fastify/routes'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeUserRoute from './remove.route'

// the requester is in group 1, the removed user in group 2 unless a test says otherwise; group 3 holds a permission
// group 1 doesn't
const groupPermissions: Record<number, string[]> = {
  1: ['usersDelete'],
  2: ['usersDelete'],
  3: ['usersDelete', 'settingsEdit'],
}

const existingUser = {
  id: 3,
  username: 'user1',
  password: 'existing-hash',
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
}

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const remove = async (id: string, { isSuper = false } = {}) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 1,
      username: 'admin',
      permissionGroupId: 1,
      isSuper,
      exp: new Date(),
    }
  })
  await app.register(pluginRoutes)
  app.register(removeUserRoute, { prefix: '/remove' })
  app.post(
    '/settings',
    { config: { name: 'settingsEdit', isPermissionNeeded: true } },
    async () => 'ok',
  )
  return await app.inject({ method: 'DELETE', url: `/remove/${id}` })
}

describe('DELETE /admin/users/remove/:id', () => {
  beforeEach(() => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockImplementation(async (groupId) => groupPermissions[groupId])
  })

  it('should need a permission and publish the topics of the data deleted with the user and of the orders that lose it', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(removeUserRoute)

    expect(routes).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'usersDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.GAME_SEARCH,
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.SEATING,
            LiveUpdateTopic.POLLS,
            LiveUpdateTopic.ANNOUNCEMENTS,
            LiveUpdateTopic.ORDERS,
            LiveUpdateTopic.ATTENDEES,
            LiveUpdateTopic.USERS,
            LiveUpdateTopic.BOARD,
            LiveUpdateTopic.DUTY,
            LiveUpdateTopic.HELP_DESK,
            LiveUpdateTopic.FOOD_RUNS,
            LiveUpdateTopic.FEEDBACK,
          ],
        },
      },
    ])
  })

  it('should remove the user', async () => {
    const removeMock = vi
      .spyOn(UsersRepository.prototype, 'remove')
      .mockResolvedValue('removed')

    const response = await remove('3')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should not remove an unknown user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')

    const response = await remove('3')

    expect(response.statusCode).toBe(404)
    expect(response.json().code).toBe('notFound')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should not let the requester remove a user whose group holds more', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      permissionGroupId: 3,
    })
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')

    const response = await remove('3')

    expect(response.statusCode).toBe(403)
    expect(response.json().code).toBe('permissionNotHeld')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should let a super user remove a user whose group holds more', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      permissionGroupId: 3,
    })
    const removeMock = vi
      .spyOn(UsersRepository.prototype, 'remove')
      .mockResolvedValue('removed')

    const response = await remove('3', { isSuper: true })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it.each([
    // removed between the load and the removal
    ['an unknown user', 'notFound', 404, 'notFound'],
    ['a super user', 'superUser', 400, 'superUserDelete'],
    // the money on it would belong to nobody, so it is paid out first
    ['a user with a balance', 'hasBalance', 400, 'userHasBalance'],
    // their lines or the cash they owe the host would go with them
    [
      'a user with an open food run share',
      'hasFoodRunShare',
      400,
      'userHasFoodRunShare',
    ],
    // the post would go while the borrower still holds the item
    ['a user with a lent post', 'hasLentPost', 400, 'userHasLentPost'],
  ] as const)(
    'should not remove %s',
    async (_name, result, statusCode, code) => {
      vi.spyOn(UsersRepository.prototype, 'remove').mockResolvedValue(result)

      const response = await remove('3')

      expect(response.statusCode).toBe(statusCode)
      expect(response.json().code).toBe(code)
    },
  )

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')

    const response = await remove('abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
