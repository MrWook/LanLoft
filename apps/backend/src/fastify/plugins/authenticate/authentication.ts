import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import findSessionUser from './findSessionUser'
import { holdsEffectivePermission, withoutView } from './effectivePermissions'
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

      // While the user views the app as a group, the routes are checked against what the group and the user both hold,
      // except those that must stay reachable whatever the group holds (the logout, `me` and the view itself), which
      // are checked against what the user really has.
      const checked = request.routeOptions.config.isViewAsExempt
        ? withoutView(user)
        : user

      // no group can be granted such a route, so a super user is the only one who passes, and not while viewing
      if (request.routeOptions.config.isSuperOnly) {
        if (!checked.isSuper) {
          throw fastify.customErrors.accessDenied({
            origin: 'Authentication middleware',
          })
        }
        return
      }

      // the group's own permissions and those of the user group, for the route's own permission or any of those that
      // also grant it
      const { name, alsoGrantedBy = [] } = request.routeOptions.config
      const isAllowed = await holdsEffectivePermission(fastify.db, checked, [
        name,
        ...alsoGrantedBy,
      ])
      if (isAllowed) {
        return
      }

      throw fastify.customErrors.accessDenied({
        origin: 'Authentication middleware',
      })
    }
  })
}

export default fastifyPlugin(authenticationPlugin)
