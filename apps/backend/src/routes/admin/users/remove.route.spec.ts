import { beforeEach, describe, expect, it, vi } from 'vitest'
import pluginRoutes from '@fastify/routes'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import UsersRepository from '../../../db/repository/Users'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeUserRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// the requester is in group 1, the removed user in group 2 unless a test says otherwise; group 3 holds a permission
// group 1 doesn't
const groupPermissions: Record<number, string[]> = {
  1: ['usersDelete'],
  2: ['usersDelete'],
  3: ['usersDelete', 'settingsEdit'],
}

// Stands in for the remove of the repository, which runs the check on the locked row of the user
const mockRemove = (
  permissionGroupId = 2,
  result: Awaited<ReturnType<UsersRepository['remove']>> = 'removed',
) =>
  vi
    .spyOn(UsersRepository.prototype, 'remove')
    .mockImplementation(async (_id, check) => {
      await check?.({ permissionGroupId })
      return result
    })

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
    const removeMock = mockRemove()

    const response = await remove('3')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3, expect.any(Function))
  })

  it('should not let the requester remove a user whose group holds more', async () => {
    mockRemove(3)

    const response = await remove('3')

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('permissionNotHeld')
  })

  it('should let a super user remove a user whose group holds more', async () => {
    const removeMock = mockRemove(3)

    const response = await remove('3', { isSuper: true })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3, expect.any(Function))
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
      mockRemove(2, result)

      const response = await remove('3')

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')

    const response = await remove('abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
