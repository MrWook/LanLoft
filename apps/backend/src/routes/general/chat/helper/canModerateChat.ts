import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import { holdsEffectivePermission } from '../../../../fastify/plugins/authenticate/effectivePermissions'

type RequestUser = FastifyRequest['user']

// No route carries this name, so the delete and send routes list it in `config.checkedPermissions` to make it grantable
export const CHAT_MODERATE_PERMISSION = 'chatModerate'

// Whoever may moderate the chat deletes any message of a chat room and writes into a read-only one: a super user, or a
// user whose group got the chatModerate permission
const canModerateChat = async (
  db: MySql2Database,
  user: RequestUser,
): Promise<boolean> => {
  if (!user) {
    return false
  }

  return holdsEffectivePermission(db, user, [CHAT_MODERATE_PERMISSION])
}

export default canModerateChat
