import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import BalanceRepository from '../../../db/repository/Balance'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeUserRoute from './remove.route'

const existingUser = {
  id: 3,
  username: 'user1',
  password: 'existing-hash',
  status: UserStatus.ACTIVE,
  isSuper: false,
  mustChangePassword: false,
  passwordChangedAt: null,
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

  it('should remove a regular user without a balance', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const balanceOfMock = vi
      .spyOn(BalanceRepository.prototype, 'balanceOf')
      .mockResolvedValue(0)
    const removeMock = vi
      .spyOn(UsersRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removeUserRoute, { prefix: '/remove' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/remove/3',
    })

    expect(response.statusCode).toBe(200)
    expect(balanceOfMock).toHaveBeenCalledWith(3)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  // the money on it would belong to nobody, so it is paid out first
  it('should not remove a user with a balance', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    vi.spyOn(BalanceRepository.prototype, 'balanceOf').mockResolvedValue(500)
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeUserRoute, { prefix: '/remove' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/remove/3',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('userHasBalance')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should not remove a super user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      isSuper: true,
    })
    const removeMock = vi.spyOn(UsersRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeUserRoute, { prefix: '/remove' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/remove/3',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe('Cannot delete superuser')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(UsersRepository.prototype, 'findById')

    const app = await setupFastify()
    app.register(removeUserRoute, { prefix: '/remove' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/remove/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})
