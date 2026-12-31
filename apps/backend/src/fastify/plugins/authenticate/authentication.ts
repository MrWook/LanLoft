import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import PermissionsRepository from '../../../db/repository/Permissions'
import findSessionUser from './findSessionUser'
import { JwtContent } from '../../../types'

const authenticationPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('onRequest', async (request) => {
    if (request.routeOptions.config.isPermissionNeeded) {
      const userData = await request.jwtVerify<JwtContent>()
      const user = await findSessionUser(fastify.db, userData.userId)
      if (!user) {
        throw fastify.customErrors.authenticationNeeded({
          origin: 'Authentication middleware',
        })
      }
      // the routes read the user from here, with the group of now rather than the one of the login
      request.user = { ...request.user!, ...user }
      const permissionsRepository = new PermissionsRepository(fastify.db)

      const foundPermission = await permissionsRepository.findRoutePermission(
        user.permissionGroupId,
        request.routeOptions.config.name,
      )

      if (!user.isSuper && !foundPermission) {
        throw fastify.customErrors.accessDenied({
          origin: 'Authentication middleware',
        })
      }
    }
  })
}

export default fastifyPlugin(authenticationPlugin)
