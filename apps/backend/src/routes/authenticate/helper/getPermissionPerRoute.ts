import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../db/repository/Permissions'
import { FlatRouteConfig } from './permissionsTypebox'

interface getPermissionsPerRouteUser {
  permissionGroupId: number
  isSuper: boolean
}

const getPermissionsPerRoute = async (
  db: MySql2Database,
  flatRouteConfigs: FlatRouteConfig,
  { permissionGroupId, isSuper }: getPermissionsPerRouteUser,
) => {
  const permissionsRepository = new PermissionsRepository(db)
  const userPermissions =
    (await permissionsRepository.findByGroupId(permissionGroupId)) ?? []

  if (isSuper) {
    return flatRouteConfigs
  }
  return flatRouteConfigs.filter((route) => {
    return (
      !route.isPermissionNeeded ||
      userPermissions.find((userPermission) => {
        return userPermission.routeName === route.name
      })
    )
  })
}

export default getPermissionsPerRoute
