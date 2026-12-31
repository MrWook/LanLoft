import type { FastifyPluginAsync } from 'fastify'
import routeLogin from './login'
import routeLogout from './logout'
import routeMe from './me'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeLogin)
  await fastify.register(routeLogout)
  await fastify.register(routeMe)
}

export default routesRegister
