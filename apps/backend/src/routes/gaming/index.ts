import type { FastifyPluginAsync } from 'fastify'
import routeEti from './playing/eti'
import routeGamesList from './playing/gamesList'
import routeGameServerCreate from './gameServer/create'
import routeGameServerEdit from './gameServer/edit'
import routeGameServerList from './gameServer/list'
import routeGameServerRemove from './gameServer/remove'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeEti)
  await fastify.register(routeGamesList)
  await fastify.register(routeGameServerCreate)
  await fastify.register(routeGameServerEdit)
  await fastify.register(routeGameServerList)
  await fastify.register(routeGameServerRemove)
}

export default routesRegister
