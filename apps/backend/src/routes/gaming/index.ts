import type { FastifyPluginAsync } from 'fastify'
import routeEti from './playing/eti'
import routeGamesList from './playing/gamesList'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeEti)
  await fastify.register(routeGamesList)
}

export default routesRegister
