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
  alsoGrantedBy: [],
  url: '/api/rules',
}
const createRoute = {
  name: 'rulesCreate',
  method: 'POST',
  isPermissionNeeded: true,
  alsoGrantedBy: [],
  url: '/api/rules',
}
const deleteRoute = {
  name: 'rulesDelete',
  method: 'DELETE',
  isPermissionNeeded: true,
  alsoGrantedBy: [],
  url: '/api/rules/:id',
}
const updateRoute = {
  name: 'rulesCreate',
  method: 'PUT',
  isPermissionNeeded: true,
  alsoGrantedBy: [],
  url: '/api/rules/:id',
}
const routes: FlatRouteConfig = [
  publicRoute,
  createRoute,
  deleteRoute,
  updateRoute,
]

const restaurantsRoute = {
  name: 'foodRunsHost',
  method: 'GET',
  isPermissionNeeded: true,
  alsoGrantedBy: ['restaurantsManage'],
  url: '/api/general/food-runs/restaurants',
}

describe('getPermissionsPerRoute', () => {
  it('should return the names of the routes the group has a permission for, without public ones', async () => {
    const findHeldRouteNamesMock = vi
      .spyOn(PermissionsRepository.prototype, 'findHeldRouteNames')
      .mockResolvedValue(['rulesCreate'])

    const result = await getPermissionsPerRoute(db, routes, {
      permissionGroupId: 2,
      isSuper: false,
    })

    expect(result).toEqual(['rulesCreate'])
    expect(findHeldRouteNamesMock).toHaveBeenCalledWith(2)
  })

  it('should return no names when the group has no permissions', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])

    const result = await getPermissionsPerRoute(db, routes, {
      permissionGroupId: 3,
      isSuper: false,
    })

    expect(result).toEqual([])
  })

  it('should return the name of every route that needs a permission for a super user, once each', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue([])

    const result = await getPermissionsPerRoute(db, routes, {
      permissionGroupId: 3,
      isSuper: true,
    })

    expect(result).toEqual(['rulesCreate', 'rulesDelete'])
  })

  it('should return the name of a route the group may call through one of its alsoGrantedBy', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockResolvedValue(['restaurantsManage'])

    const result = await getPermissionsPerRoute(
      db,
      [...routes, restaurantsRoute],
      { permissionGroupId: 2, isSuper: false },
    )

    expect(result).toEqual(['foodRunsHost'])
  })
})
