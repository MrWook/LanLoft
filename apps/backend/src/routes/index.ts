import type { FastifyPluginAsync } from 'fastify'
import routeAuthenticate from './authenticate'
import routeGlobal from './global'
import routeGaming from './gaming'
import routeAdmin from './admin'
import routeGeneral from './general'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeAuthenticate, { prefix: 'auth/' })
  await fastify.register(routeGlobal)
  await fastify.register(routeGaming)
  await fastify.register(routeGeneral)
  await fastify.register(routeAdmin, { prefix: 'admin/' })
}

export default routesRegister
