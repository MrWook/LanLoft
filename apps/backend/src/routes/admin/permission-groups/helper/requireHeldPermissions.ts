import type { FastifyInstance, FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../../db/repository/Permissions'
import requireRequestUser from '../../../gaming/tournaments/helper/requireRequestUser'
import getGrantablePermissions from './getGrantablePermissions'

const findRouteNames = async (fastify: FastifyInstance, groupId: number) =>
  (
    (await new PermissionsRepository(fastify.db).findByGroupId(groupId)) ?? []
  ).map((permission) => permission.routeName)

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
  if (user.isSuper) {
    return
  }
  const grantableRouteNames = new Set(
    getGrantablePermissions(fastify.routes).map(
      (permission) => permission.name,
    ),
  )
  const heldRouteNames = new Set(
    await findRouteNames(fastify, user.permissionGroupId),
  )
  if (
    routeNames.some(
      (routeName) =>
        grantableRouteNames.has(routeName) && !heldRouteNames.has(routeName),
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
