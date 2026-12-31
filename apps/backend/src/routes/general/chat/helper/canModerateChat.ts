import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../../db/repository/Permissions'

type RequestUser = FastifyRequest['user']

// No route carries this name, so the delete route lists it in `config.checkedPermissions` to make it grantable
export const CHAT_MODERATE_PERMISSION = 'chatModerate'

// Whoever may moderate the chat deletes any message of a chat room: a super user, or a user whose group got the
// chatModerate permission
const canModerateChat = async (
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
    CHAT_MODERATE_PERMISSION,
  )

  return permission !== null
}

export default canModerateChat
