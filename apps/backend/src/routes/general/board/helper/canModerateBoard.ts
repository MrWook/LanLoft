import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../../db/repository/Permissions'

type RequestUser = FastifyRequest['user']

// No route carries this name, so the routes that moderate list it in `config.checkedPermissions` to make it grantable
export const BOARD_MODERATE_PERMISSION = 'boardModerate'

// Whoever may moderate the board handles any post: a super user, or a user whose group got the boardModerate permission
const canModerateBoard = async (
  db: MySql2Database,
  user: RequestUser,
): Promise<boolean> => {
  if (!user) {
    return false
  }

  if (user.isSuper) {
    return true
  }

  const permission = await new PermissionsRepository(db).findRoutePermission(
    user.permissionGroupId,
    BOARD_MODERATE_PERMISSION,
  )

  return permission !== null
}

export type { RequestUser }
export default canModerateBoard
