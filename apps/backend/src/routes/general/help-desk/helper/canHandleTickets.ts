import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../../db/repository/Permissions'

type RequestUser = FastifyRequest['user']

// The claim route carries this name, so its permission is grantable without a `checkedPermissions` entry
export const HELP_DESK_HANDLE_PERMISSION = 'helpDeskClaim'

// Whoever may handle tickets: a super user, or a user whose group got the helpDeskClaim permission
const canHandleTickets = async (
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
    HELP_DESK_HANDLE_PERMISSION,
  )

  return permission !== null
}

export type { RequestUser }
export default canHandleTickets
