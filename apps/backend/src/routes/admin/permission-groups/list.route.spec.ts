import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import pluginRoutes from '@fastify/routes'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import setupFastify from '../../../../tests/setup/setupFastify'
import listPermissionGroupsRoute from './list.route'

const setupApp = async () => {
  const app = await setupFastify()
  await app.register(pluginRoutes)
  app.register(listPermissionGroupsRoute, { prefix: '/permission-groups' })
  app.post(
    '/timetable',
    { config: { name: 'timetableCreate', isPermissionNeeded: true } },
    async () => 'ok',
  )
  app.get(
    '/timetable',
    { config: { name: 'timetableList', isPermissionNeeded: false } },
    async () => 'ok',
  )
  await app.ready()
  return app
}

describe('GET /admin/permission-groups', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listPermissionGroupsRoute, {
      prefix: '/permission-groups',
    })

    // next to the implicit HEAD route
    expect(routes).toContainEqual({
      method: 'GET',
      config: { name: 'permissionGroupsList', isPermissionNeeded: true },
    })
  })

  it('should list the groups and the permissions that can be granted', async () => {
    const groups = [
      { id: 1, name: 'admin', routeNames: [], userCount: 1 },
      {
        id: 2,
        name: 'user',
        routeNames: ['pollVote', 'seatingCheckIn'],
        userCount: 30,
      },
    ]
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findAllWithPermissions',
    ).mockResolvedValue(groups)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/permission-groups',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      permissionGroups: groups,
      grantablePermissions: [
        {
          name: 'permissionGroupsList',
          method: 'GET',
          url: '/permission-groups',
          area: 'permissionGroups',
        },
        {
          name: 'timetableCreate',
          method: 'POST',
          url: '/timetable',
          area: '',
        },
      ],
    })
  })
})
