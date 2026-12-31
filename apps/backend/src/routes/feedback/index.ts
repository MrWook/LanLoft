import type { FastifyPluginAsync } from 'fastify'
import routeList from '../admin/feedbackList'
import routeCreate from '../feedbackCreate'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeList)
  await fastify.register(routeCreate)
}

export default routesRegister
