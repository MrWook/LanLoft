import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { FastifyRequest } from 'fastify'
import type { JwtContent } from '../../../types'
import findSessionUser from './findSessionUser'

export interface RequestUser {
  userId: number
  permissionGroupId: number
  isSuper: boolean
}

// The user of a route that is public but answers by who asks. A missing, invalid or outdated token is a guest (null),
// and so is a blocked or deleted user: the token stays valid for days, so the user is read again, as the
// authentication hook does, and the group and super flag are those of now. A user who must change the password is
// refused every protected route, so a public one holds back from them what those routes show.
const findRequestUser = async (
  db: MySql2Database,
  request: FastifyRequest,
): Promise<RequestUser | null> => {
  let token: JwtContent
  try {
    token = await request.jwtVerify<JwtContent>()
  } catch {
    return null
  }
  const user = await findSessionUser(db, token)
  if (!user || user.mustChangePassword) {
    return null
  }
  return {
    userId: token.userId,
    permissionGroupId: user.permissionGroupId,
    isSuper: user.isSuper,
  }
}

export default findRequestUser
