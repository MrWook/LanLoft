import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import { holdsEffectivePermission } from '../../../../fastify/plugins/authenticate/effectivePermissions'

type RequestUser = FastifyRequest['user']

// No route carries this name, so the routes that check it list it in `config.checkedPermissions` to make it grantable
export const FOOD_RUNS_MANAGE_PERMISSION = 'foodRunsManage'

// Whoever may manage a run: its host, a super user, or a user whose group got the foodRunsManage permission. A run
// whose host was deleted has nobody to match, so only the others manage it.
const canManageFoodRun = async (
  db: MySql2Database,
  user: RequestUser,
  hostUserId: number | null,
): Promise<boolean> => {
  if (!user) {
    return false
  }

  if (user.userId === hostUserId) {
    return true
  }

  return holdsEffectivePermission(db, user, [FOOD_RUNS_MANAGE_PERMISSION])
}

export type { RequestUser }
export default canManageFoodRun
