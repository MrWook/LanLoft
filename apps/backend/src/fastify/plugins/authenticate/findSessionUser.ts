import type { MySql2Database } from 'drizzle-orm/mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import type { JwtContent } from '../../../types'
import { toTokenTime } from './passwordChangedAt'
import { getSessionEpoch } from './sessionEpoch'

// The token holds what was true at the login and stays valid for days. The user is read again for every request, so
// blocking, deleting or moving a user to another group takes effect with their next request. Null ends the session
const findSessionUser = async (
  db: MySql2Database,
  token: Pick<JwtContent, 'userId' | 'passwordChangedAt' | 'sessionEpoch'>,
): Promise<{
  username: string
  permissionGroupId: number
  isSuper: boolean
  mustChangePassword: boolean
} | null> => {
  // A token from before the last restore belongs to a database that is gone, see sessionEpoch.ts. Checked first, as
  // it needs no query.
  const epoch = getSessionEpoch()
  if (epoch !== null && token.sessionEpoch !== epoch) {
    return null
  }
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
  // the name of now too, as an admin may have renamed the user since the login
  return {
    username: user.username,
    permissionGroupId: user.permissionGroupId,
    isSuper: user.isSuper,
    mustChangePassword: user.mustChangePassword,
  }
}

export default findSessionUser
