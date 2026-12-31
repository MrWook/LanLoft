import type { MySql2Database } from 'drizzle-orm/mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import type { JwtContent } from '../../../types'
import { toTokenTime } from './passwordChangedAt'

// The token holds what was true at the login and stays valid for days. The user is read again for every request, so
// blocking, deleting or moving a user to another group takes effect with their next request. Null ends the session
const findSessionUser = async (
  db: MySql2Database,
  token: Pick<JwtContent, 'userId' | 'passwordChangedAt'>,
): Promise<{
  permissionGroupId: number
  isSuper: boolean
  mustChangePassword: boolean
} | null> => {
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
  return {
    permissionGroupId: user.permissionGroupId,
    isSuper: user.isSuper,
    mustChangePassword: user.mustChangePassword,
  }
}

export default findSessionUser
