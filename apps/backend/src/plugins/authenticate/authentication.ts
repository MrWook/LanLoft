import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import PermissionsRepository from '../../db/repository/Permissions'
import { JwtContent } from '../../types'

const authenticationPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('onRequest', async (request) => {
    if (request.routeOptions.config.isPermissionNeeded) {
      const userData = await request.jwtVerify<JwtContent>()
      const permissionsRepository = new PermissionsRepository(fastify.db)

      const foundPermission = await permissionsRepository.findRoutePermission(
        userData.permissionGroupId,
        request.routeOptions.config.name,
      )
      // TODO database need to be filled with new setup
      console.log('HEYHO', foundPermission)
    }
  })
}

export default fastifyPlugin(authenticationPlugin)
