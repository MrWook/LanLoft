import type { FastifyInstance, FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../../db/repository/Permissions'
import effectivePermissions from '../../../../fastify/plugins/authenticate/effectivePermissions'
import requireRequestUser from '../../../gaming/tournaments/helper/requireRequestUser'
import getGrantablePermissions from './getGrantablePermissions'

const findRouteNames = (fastify: FastifyInstance, groupId: number) =>
  new PermissionsRepository(fastify.db).findHeldRouteNames(groupId)

// Unless super, the requester can only hand out the permissions their own group holds. Granting a group more, or
// putting a user (themselves included) into a group that holds more, would let a member of a group with a few admin
// permissions take all of them. Only the permissions of existing routes count, the seed grants some for routes to come
const requireHeldPermissions = async (
  fastify: FastifyInstance,
  request: Pick<FastifyRequest, 'user'>,
  routeNames: string[],
  origin: string,
): Promise<void> => {
  const user = requireRequestUser(fastify, request, origin)
  // While viewing as a group, the requester holds what the group and they both hold, and a super user holds only the
  // group's
  const held = await effectivePermissions(fastify.db, user)
  if (held === 'all') {
    return
  }
  const grantableRouteNames = new Set(
    getGrantablePermissions(fastify.routes).map(
      (permission) => permission.name,
    ),
  )
  if (
    routeNames.some(
      (routeName) => grantableRouteNames.has(routeName) && !held.has(routeName),
    )
  ) {
    throw fastify.customErrors.permissionNotHeld({ origin })
  }
}

// a user of the group gets every permission of it
export const requireHeldGroup = async (
  fastify: FastifyInstance,
  request: Pick<FastifyRequest, 'user'>,
  groupId: number,
  origin: string,
): Promise<void> => {
  if (requireRequestUser(fastify, request, origin).isSuper) {
    return
  }
  await requireHeldPermissions(
    fastify,
    request,
    await findRouteNames(fastify, groupId),
    origin,
  )
}

export default requireHeldPermissions
