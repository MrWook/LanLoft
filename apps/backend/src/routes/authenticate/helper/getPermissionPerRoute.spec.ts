import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../db/repository/Permissions'
import getPermissionsPerRoute from './getPermissionPerRoute'
import type { FlatRouteConfig } from './permissionsTypebox'

const db = {} as MySql2Database

const publicRoute = {
  name: 'rulesList',
  method: 'GET',
  isPermissionNeeded: false,
  url: '/api/rules',
}
const createRoute = {
  name: 'rulesCreate',
  method: 'POST',
  isPermissionNeeded: true,
  url: '/api/rules',
}
const deleteRoute = {
  name: 'rulesDelete',
  method: 'DELETE',
  isPermissionNeeded: true,
  url: '/api/rules/:id',
}
const routes: FlatRouteConfig = [publicRoute, createRoute, deleteRoute]

describe('getPermissionsPerRoute', () => {
  it('should return public routes and routes the group has a permission for', async () => {
    const findHeldRouteNamesMock = vi
      .spyOn(PermissionsRepository.prototype, 'findHeldRouteNames')
      .mockResolvedValue(['rulesCreate'])

    const result = await getPermissionsPerRoute(db, routes, {
      permissionGroupId: 2,
      isSuper: false,
    })

    expect(result).toEqual([publicRoute, createRoute])
    expect(findHeldRouteNamesMock).toHaveBeenCalledWith(2)
  })

  it('should return only public routes when the group has no permissions', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])

    const result = await getPermissionsPerRoute(db, routes, {
      permissionGroupId: 3,
      isSuper: false,
    })

    expect(result).toEqual([publicRoute])
  })

  it('should return every route for a super user', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])

    const result = await getPermissionsPerRoute(db, routes, {
      permissionGroupId: 3,
      isSuper: true,
    })

    expect(result).toEqual(routes)
  })
})
