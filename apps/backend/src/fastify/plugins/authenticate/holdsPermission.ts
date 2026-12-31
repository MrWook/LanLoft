import type { FastifyInstance, FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../db/repository/Permissions'
import type { JwtContent } from '../../../types'
import findSessionUser from './findSessionUser'

// For a public route that shows more to the holders of a permission: a missing, invalid or outdated token is a guest,
// who holds none.
const holdsPermission = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  permission: string,
): Promise<boolean> => {
  let token: JwtContent
  try {
    token = await request.jwtVerify<JwtContent>()
  } catch {
    return false
  }
  // The group of now, so a user moved out of the admins since the login no longer holds it. A user who must change the
  // password is refused every protected route, so a public one holds back from them what those routes show.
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
      permission,
    )) !== null
  )
}

export default holdsPermission
