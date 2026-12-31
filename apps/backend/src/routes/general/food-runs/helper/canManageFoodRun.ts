import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../../db/repository/Permissions'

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

  if (user.isSuper || user.userId === hostUserId) {
    return true
  }

  const permission = await new PermissionsRepository(db).findRoutePermission(
    user.permissionGroupId,
    FOOD_RUNS_MANAGE_PERMISSION,
  )

  return permission !== null
}

export type { RequestUser }
export default canManageFoodRun
