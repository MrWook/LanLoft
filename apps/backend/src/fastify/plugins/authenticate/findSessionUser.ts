import type { MySql2Database } from 'drizzle-orm/mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import PermissionsRepository from '../../../db/repository/Permissions'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import { VIEW_AS_PERMISSION } from '@repo/shared/src/api/authenticate/viewAs.schema'
import type { JwtContent } from '../../../types'
import type { ViewAs } from './effectivePermissions'
import { toTokenTime } from './passwordChangedAt'
import { getSessionEpoch } from './sessionEpoch'

// The view the token claims, if the admin may still have it and the group still exists: an admin who lost the
// permission or whose group was deleted runs with their real permissions, so neither locks them out. The permission is
// checked against the admin's own group, as the view must not widen it.
const findViewAs = async (
  db: MySql2Database,
  viewAsGroupId: number,
  user: { permissionGroupId: number; isSuper: boolean },
): Promise<ViewAs | null> => {
  if (!user.isSuper) {
    const permission = await new PermissionsRepository(db).findRoutePermission(
      user.permissionGroupId,
      VIEW_AS_PERMISSION,
    )
    if (!permission) {
      return null
    }
  }
  const group = await new PermissionGroupsRepository(db).findById(viewAsGroupId)
  if (!group) {
    return null
  }
  return {
    permissionGroupId: group.id,
    name: group.name,
    isViewerSuper: user.isSuper,
  }
}

// The token holds what was true at the login and stays valid for days. The user is read again for every request, so
// blocking, deleting or moving a user to another group takes effect with their next request. Null ends the session
const findSessionUser = async (
  db: MySql2Database,
  token: Pick<
    JwtContent,
    'userId' | 'passwordChangedAt' | 'sessionEpoch' | 'viewAsGroupId'
  >,
): Promise<{
  username: string
  permissionGroupId: number
  isSuper: boolean
  mustChangePassword: boolean
  viewAs: ViewAs | null
} | null> => {
  // A token from before the last restore belongs to a database that is gone, see sessionEpoch.ts. Checked first, as
  // it needs no query.
  const epoch = getSessionEpoch()
  if (epoch !== null && token.sessionEpoch !== epoch) {
    return null
  }
  const user = await new UsersRepository(db).findSession(token.userId)
  if (user?.status !== UserStatus.ACTIVE) {
    return null
  }
  // A token issued before the password was last changed was issued for a password that may be known to others, e.g.
  // on a computer left logged in. Compared for equality, so the tokens from before the column (without the claim)
  // stay valid as long as the password isn't changed
  if (
    toTokenTime(user.passwordChangedAt) !== (token.passwordChangedAt ?? null)
  ) {
    return null
  }
  const viewAs =
    token.viewAsGroupId === undefined || token.viewAsGroupId === null
      ? null
      : await findViewAs(db, token.viewAsGroupId, user)
  // the name of now too, as an admin may have renamed the user since the login. While viewing, the user is no super
  // user: the view gives what the group holds, and the shortcuts of a super user would give everything.
  return {
    username: user.username,
    permissionGroupId: user.permissionGroupId,
    isSuper: viewAs ? false : user.isSuper,
    mustChangePassword: user.mustChangePassword,
    viewAs,
  }
}

export default findSessionUser
