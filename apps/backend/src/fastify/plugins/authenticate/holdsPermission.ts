import type { FastifyInstance, FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../db/repository/Permissions'
import buildFlatRoutesConfig from '../../../routes/authenticate/helper/buildFlatRoutesConfig'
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
  // The routes of the permission may also be granted by others, which let the call through as well (see
  // authentication.ts). A spec that registers single routes has no route list, which leaves the permission alone.
  const alsoGrantedBy = fastify.hasDecorator('routes')
    ? buildFlatRoutesConfig(fastify.routes)
        .filter((route) => route.name === permission)
        .flatMap((route) => route.alsoGrantedBy)
    : []
  const permissionsRepository = new PermissionsRepository(fastify.db)
  for (const permissionName of [permission, ...alsoGrantedBy]) {
    const foundPermission = await permissionsRepository.findRoutePermission(
      user.permissionGroupId,
      permissionName,
    )
    if (foundPermission) {
      return true
    }
  }
  return false
}

export default holdsPermission
