import { describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import dutyUsersRoute from './users.route'

describe('GET /general/duty/users', () => {
  it('shares the permission to plan a shift and publishes nothing', async () => {
    const routes = await routeConfigsOf(dutyUsersRoute)

    // fastify adds a HEAD route to the GET with the same config
    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({ isPermissionNeeded: true, name: 'dutyCreate' })
    }
  })

  it('lists the active users by their nickname, or the username without one, sorted by it', async () => {
    const findMock = vi
      .spyOn(UsersRepository.prototype, 'findByStatus')
      .mockResolvedValue([
        storedUser({ id: 3, username: 'zed', nickname: null }),
        storedUser({ id: 4, username: 'bob', nickname: 'Anna' }),
      ])

    const response = await injectAs(dutyUsersRoute, {
      method: 'GET',
      url: '/tournaments/users',
    })

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledWith(UserStatus.ACTIVE)
    // nothing but the name leaves the route, no password hash, status or contact
    expect(response.json()).toEqual({
      users: [
        { id: 4, displayName: 'Anna' },
        { id: 3, displayName: 'zed' },
      ],
    })
  })
})
