import type { MySql2Database } from 'drizzle-orm/mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'

// The token holds what was true at the login and stays valid for days. The user is read again for every request, so
// blocking, deleting or moving a user to another group takes effect with their next request. Null ends the session
const findSessionUser = async (
  db: MySql2Database,
  userId: number,
): Promise<{
  permissionGroupId: number
  isSuper: boolean
  mustChangePassword: boolean
} | null> => {
  const user = await new UsersRepository(db).findSession(userId)
  if (user?.status !== UserStatus.ACTIVE) {
    return null
  }
  return {
    permissionGroupId: user.permissionGroupId,
    isSuper: user.isSuper,
    mustChangePassword: user.mustChangePassword,
  }
}

export default findSessionUser
