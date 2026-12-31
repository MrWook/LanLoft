import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import routeFeedback from './feedback'
import routeAuthenticate from './authenticate'
import routeTypeList from './typeList'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeFeedback)
  await fastify.register(routeAuthenticate)
  await fastify.register(routeTypeList)

  fastify.get('/.well-known/server-health', async () => {})
}

export default fastifyPlugin(routesRegister)
