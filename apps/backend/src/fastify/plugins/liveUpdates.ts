import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import PermissionsRepository from '../../db/repository/Permissions'
import LiveUpdatesService from '../../services/LiveUpdates'

// A route names the topics whose data it changes in `config.liveUpdateTopics`, they are published once it
// succeeded. The clients connect through routes/live-updates/liveUpdates.route.ts.
const liveUpdatesPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorate(
    'liveUpdates',
    new LiveUpdatesService(undefined, undefined, (permissionGroupId) =>
      new PermissionsRepository(fastify.db).findHeldRouteNames(
        permissionGroupId,
      ),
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
