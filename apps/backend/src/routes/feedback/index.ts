import type { FastifyPluginAsync } from 'fastify'
import routeList from './list'
import routeCreate from './create'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeList)
  await fastify.register(routeCreate)
}

export default routesRegister
