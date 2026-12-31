import type { FastifyInstance, FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../db/repository/Permissions'
import findRequestUser from './findRequestUser'

// For a public route that shows more to the holders of a permission: a guest holds none. The group is that of now, so
// a user moved out of the admins since the login no longer holds it.
const holdsPermission = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  permission: string,
): Promise<boolean> => {
  const user = await findRequestUser(fastify.db, request)
  if (!user) {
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
