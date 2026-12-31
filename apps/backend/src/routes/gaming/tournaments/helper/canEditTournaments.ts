import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../../db/repository/Permissions'
import type { RequestUser } from '../../../../fastify/plugins/authenticate/findRequestUser'

// Whoever may edit tournaments also sees the drafts: a super user, or a user whose group got the permission of the
// edit route. The user comes from findRequestUser, so both are read from the database, not from the token
const canEditTournaments = async (
  db: MySql2Database,
  user: RequestUser | null,
): Promise<boolean> => {
  if (!user) {
    return false
  }

  if (user.isSuper) {
    return true
  }

  const permission = await new PermissionsRepository(db).findRoutePermission(
    user.permissionGroupId,
    'tournamentEdit',
  )

  return permission !== null
}

export default canEditTournaments
