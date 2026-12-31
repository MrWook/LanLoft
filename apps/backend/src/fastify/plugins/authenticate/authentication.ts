import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import PermissionsRepository from '../../../db/repository/Permissions'
import { JwtContent } from '../../../types'

const authenticationPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('onRequest', async (request) => {
    if (request.routeOptions.config.isPermissionNeeded) {
      const userData = await request.jwtVerify<JwtContent>()
      const permissionsRepository = new PermissionsRepository(fastify.db)

      const foundPermission = await permissionsRepository.findRoutePermission(
        userData.permissionGroupId,
        request.routeOptions.config.name,
      )

      if (!userData.isSuper && !foundPermission) {
        throw fastify.customErrors.accessDenied({
          origin: 'Authentication middleware',
        })
      }
    }
  })
}

export default fastifyPlugin(authenticationPlugin)
