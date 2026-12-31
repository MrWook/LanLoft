import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import routeFeedback from './feedback'
import routeAuthenticate from './authenticate'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeFeedback)
  await fastify.register(routeAuthenticate)
}

export default fastifyPlugin(routesRegister)
