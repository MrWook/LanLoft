import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import pendingCountRoute from './pendingCount.route'

describe('GET /admin/users/pending-count', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(pendingCountRoute)

    // fastify adds a HEAD route to every GET route
    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'usersPendingCount', isPermissionNeeded: true },
      },
    ])
  })

  it('should count the registered users', async () => {
    const countMock = vi
      .spyOn(UsersRepository.prototype, 'countByStatus')
      .mockResolvedValue(4)

    const app = await setupFastify()
    app.register(pendingCountRoute)
    const response = await app.inject({
      method: 'GET',
      url: '/pending-count',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ count: 4 })
    expect(countMock).toHaveBeenCalledWith(UserStatus.REGISTERED)
  })
})
