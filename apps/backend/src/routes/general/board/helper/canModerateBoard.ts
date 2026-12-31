import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import { holdsEffectivePermission } from '../../../../fastify/plugins/authenticate/effectivePermissions'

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

  return holdsEffectivePermission(db, user, [BOARD_MODERATE_PERMISSION])
}

export type { RequestUser }
export default canModerateBoard
