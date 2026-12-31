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
  const heldRouteNames = new Set(
    await permissionsRepository.findHeldRouteNames(permissionGroupId),
  )

  // Only the names the frontend checks go out: a public route needs no check, and several methods may share a name.
  // A route counts as held through any of its alsoGrantedBy as well, as the authentication plugin lets the call through.
  const names = flatRouteConfigs
    .filter((route) => route.isPermissionNeeded)
    .filter(
      (route) =>
        isSuper ||
        [route.name, ...route.alsoGrantedBy].some((name) =>
          heldRouteNames.has(name),
        ),
    )
    .map((route) => route.name)
  return [...new Set(names)]
}

export default getPermissionsPerRoute
