import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import PermissionsRepository from '../../../db/repository/Permissions'
import findSessionUser from './findSessionUser'
import { JwtContent } from '../../../types'

export const PASSWORD_CHANGE_ROUTE_NAME = 'profileUpdate'

const authenticationPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('onRequest', async (request) => {
    if (request.routeOptions.config.isPermissionNeeded) {
      const userData = await request.jwtVerify<JwtContent>()
      const user = await findSessionUser(fastify.db, userData)
      // jwtVerify set request.user from the token, so it is only missing along with the user
      if (!user || !request.user) {
        throw fastify.customErrors.authenticationNeeded({
          origin: 'Authentication middleware',
        })
      }
      // the routes read the user from here, with the group of now rather than the one of the login
      request.user = { ...request.user, ...user }

      // Someone else chose the password, so it may be known to others: the password change is the only route left,
      // and it is open whatever the group holds, as the user would be stuck otherwise
      if (user.mustChangePassword) {
        if (request.routeOptions.config.name !== PASSWORD_CHANGE_ROUTE_NAME) {
          throw fastify.customErrors.passwordChangeRequired({
            origin: 'Authentication middleware',
          })
        }
        return
      }

      // no group can be granted such a route, so a super user is the only one who passes
      if (request.routeOptions.config.isSuperOnly) {
        if (!user.isSuper) {
          throw fastify.customErrors.accessDenied({
            origin: 'Authentication middleware',
          })
        }
        return
      }

      if (user.isSuper) {
        return
      }

      // the group's own permissions and those of the user group, for the route's own permission or any of those that
      // also grant it
      const permissionsRepository = new PermissionsRepository(fastify.db)
      const { name, alsoGrantedBy = [] } = request.routeOptions.config
      for (const permissionName of [name, ...alsoGrantedBy]) {
        const foundPermission = await permissionsRepository.findRoutePermission(
          user.permissionGroupId,
          permissionName,
        )
        if (foundPermission) {
          return
        }
      }

      throw fastify.customErrors.accessDenied({
        origin: 'Authentication middleware',
      })
    }
  })
}

export default fastifyPlugin(authenticationPlugin)
