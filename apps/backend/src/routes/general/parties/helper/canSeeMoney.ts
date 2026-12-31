import type { FastifyInstance, FastifyRequest } from 'fastify'
import findSessionUser from '../../../../fastify/plugins/authenticate/findSessionUser'
import PermissionsRepository from '../../../../db/repository/Permissions'
import type { JwtContent } from '../../../../types'

// The money of a recap is what the orders report shows, so it takes the report's permission.
export const MONEY_PERMISSION = 'ordersAdminReport'

// The recap routes are public: a missing, invalid or outdated token is a guest, who gets the recap without the money.
const canSeeMoney = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
): Promise<boolean> => {
  let token: JwtContent
  try {
    token = await request.jwtVerify<JwtContent>()
  } catch {
    return false
  }
  // The group of now, so a user moved out of the admins since the login no longer sees it. A user who must change the
  // password is refused every protected route, the orders report included, so the recap keeps the money from them too.
  const user = await findSessionUser(fastify.db, token)
  if (!user || user.mustChangePassword) {
    return false
  }
  if (user.isSuper) {
    return true
  }
  return (
    (await new PermissionsRepository(fastify.db).findRoutePermission(
      user.permissionGroupId,
      MONEY_PERMISSION,
    )) !== null
  )
}

export default canSeeMoney
