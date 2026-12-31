import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../db/repository/Permissions'
import getPermissionsPerRoute from '../../../routes/authenticate/helper/getPermissionPerRoute'
import type { FlatRouteConfig } from '../../../routes/authenticate/helper/permissionsTypebox'

// The group an admin views the app as. `isViewerSuper` is the real flag of the admin, which the session reports as
// false while viewing: a super user holds everything, so the view gives exactly what the group holds.
export interface ViewAs {
  permissionGroupId: number
  name: string
  isViewerSuper: boolean
}

// The user as the session reports them: `isSuper` is false while viewing, and a view always names its group.
export interface SessionUser {
  permissionGroupId: number
  isSuper: boolean
  viewAs?: ViewAs | null
}

// The user as they are without the view, for the routes that stay reachable whatever the group holds
export const withoutView = <User extends SessionUser>(user: User): User =>
  user.viewAs
    ? { ...user, isSuper: user.viewAs.isViewerSuper, viewAs: null }
    : user

const holdsAny = async (
  permissionsRepository: PermissionsRepository,
  permissionGroupId: number,
  names: readonly string[],
): Promise<boolean> => {
  for (const name of names) {
    const found = await permissionsRepository.findRoutePermission(
      permissionGroupId,
      name,
    )
    if (found) {
      return true
    }
  }
  return false
}

// Whether the user may use a route that is granted by any of these permissions (the route's own name and its
// alsoGrantedBy). While viewing, the group and the admin have to hold it, so the view never grants more than the
// admin has; a super user holds everything, so only the group counts.
export const holdsEffectivePermission = async (
  db: MySql2Database,
  user: SessionUser,
  names: readonly string[],
): Promise<boolean> => {
  const permissionsRepository = new PermissionsRepository(db)
  const { viewAs } = user
  if (!viewAs) {
    return (
      user.isSuper ||
      (await holdsAny(permissionsRepository, user.permissionGroupId, names))
    )
  }
  const isHeldByGroup = await holdsAny(
    permissionsRepository,
    viewAs.permissionGroupId,
    names,
  )
  if (!isHeldByGroup) {
    return false
  }
  return (
    viewAs.isViewerSuper ||
    (await holdsAny(permissionsRepository, user.permissionGroupId, names))
  )
}

// The permissions the user has right now: 'all' for a super user without a view, else the names of the group, within
// those of the admin while viewing
const effectivePermissions = async (
  db: MySql2Database,
  user: SessionUser,
): Promise<ReadonlySet<string> | 'all'> => {
  const permissionsRepository = new PermissionsRepository(db)
  const { viewAs } = user
  if (!viewAs) {
    if (user.isSuper) {
      return 'all'
    }
    const held = await permissionsRepository.findHeldRouteNames(
      user.permissionGroupId,
    )
    return new Set(held)
  }
  const ofGroup = await permissionsRepository.findHeldRouteNames(
    viewAs.permissionGroupId,
  )
  if (viewAs.isViewerSuper) {
    return new Set(ofGroup)
  }
  const ofAdmin = new Set(
    await permissionsRepository.findHeldRouteNames(user.permissionGroupId),
  )
  return new Set(ofGroup.filter((name) => ofAdmin.has(name)))
}

// The names of the routes the user may call, as `me` lists them
export const effectiveRouteNames = async (
  db: MySql2Database,
  flatRouteConfigs: FlatRouteConfig,
  user: SessionUser,
): Promise<string[]> => {
  const { viewAs } = user
  if (!viewAs) {
    return getPermissionsPerRoute(db, flatRouteConfigs, user)
  }
  const ofGroup = await getPermissionsPerRoute(db, flatRouteConfigs, {
    permissionGroupId: viewAs.permissionGroupId,
    isSuper: false,
  })
  if (viewAs.isViewerSuper) {
    return ofGroup
  }
  const ofAdmin = new Set(
    await getPermissionsPerRoute(db, flatRouteConfigs, {
      permissionGroupId: user.permissionGroupId,
      isSuper: false,
    }),
  )
  return ofGroup.filter((name) => ofAdmin.has(name))
}

export default effectivePermissions
