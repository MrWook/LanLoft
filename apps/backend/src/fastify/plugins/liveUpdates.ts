import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import PermissionsRepository from '../../db/repository/Permissions'
import effectivePermissions from './authenticate/effectivePermissions'
import LiveUpdatesService from '../../services/LiveUpdates'

// A route names the topics whose data it changes in `config.liveUpdateTopics`, they are published once it
// succeeded. The clients connect through routes/live-updates/liveUpdates.route.ts.
const liveUpdatesPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorate(
    'liveUpdates',
    new LiveUpdatesService(
      undefined,
      undefined,
      async (permissionGroupId, viewAs) => {
        if (!viewAs) {
          return new PermissionsRepository(fastify.db).findHeldRouteNames(
            permissionGroupId,
          )
        }
        // The viewing admin keeps their socket, which only gets what the group and the admin both hold.
        const held = await effectivePermissions(fastify.db, {
          permissionGroupId,
          isSuper: false,
          viewAs,
        })
        return held === 'all' ? [] : [...held]
      },
    ),
  )

  fastify.addHook('onResponse', async (request, reply) => {
    const topics = request.routeOptions.config.liveUpdateTopics
    if (topics && reply.statusCode < 400) {
      fastify.liveUpdates.publish(topics)
    }
  })

  fastify.addHook('onClose', async () => {
    fastify.liveUpdates.stop()
  })
}

export default fastifyPlugin(liveUpdatesPlugin)
