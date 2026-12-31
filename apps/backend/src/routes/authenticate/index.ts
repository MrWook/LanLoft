import type { FastifyPluginAsync } from 'fastify'
import routeLogin from './login'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeLogin)
}

export default routesRegister
