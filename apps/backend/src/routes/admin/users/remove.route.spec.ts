import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeUserRoute from './remove.route'

const remove = async (id: string) => {
  const app = await setupFastify()
  app.register(removeUserRoute, { prefix: '/remove' })
  return await app.inject({ method: 'DELETE', url: `/remove/${id}` })
}

describe('DELETE /admin/users/remove/:id', () => {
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

  it.each([
    ['an unknown user', 'notFound', 404, 'notFound'],
    ['a super user', 'superUser', 400, 'superUserDelete'],
    // the money on it would belong to nobody, so it is paid out first
    ['a user with a balance', 'hasBalance', 400, 'userHasBalance'],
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
