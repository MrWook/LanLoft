import type { FastifyInstance, FastifyRequest } from 'fastify'
import buildFlatRoutesConfig from '../../../routes/authenticate/helper/buildFlatRoutesConfig'
import findRequestUser from './findRequestUser'
import { holdsEffectivePermission } from './effectivePermissions'

// For a public route that shows more to the holders of a permission: a guest holds none. The group is that of now, so
// a user moved out of the admins since the login no longer holds it. While viewing as a group, only what the group
// and the admin both hold counts.
const holdsPermission = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  permission: string,
): Promise<boolean> => {
  const user = await findRequestUser(fastify.db, request)
  if (!user) {
    return false
  }
  // The routes of the permission may also be granted by others, which let the call through as well (see
  // authentication.ts). A spec that registers single routes has no route list, which leaves the permission alone.
  const alsoGrantedBy = fastify.hasDecorator('routes')
    ? buildFlatRoutesConfig(fastify.routes)
        .filter((route) => route.name === permission)
        .flatMap((route) => route.alsoGrantedBy)
    : []
  return holdsEffectivePermission(fastify.db, user, [
    permission,
    ...alsoGrantedBy,
  ])
}

export default holdsPermission
