import type { FastifyPluginAsync } from 'fastify'
import routeEti from './playing/eti'
import routePlayingGamesList from './playing/gamesList'
import routeGameServerCreate from './gameServers/create'
import routeGameServerEdit from './gameServers/edit'
import routeGameServerList from './gameServers/list'
import routeGameServerRemove from './gameServers/remove'
import routeGamesCreate from './game-information/create'
import routeGamesEdit from './game-information/edit'
import routeGamesList from './game-information/list'
import routeGamesRemove from './game-information/remove'
import routeTimetableCreate from './timetable/create'
import routeTimetableEdit from './timetable/edit'
import routeTimetableList from './timetable/list'
import routeTimetableRemove from './timetable/remove'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeEti)
  await fastify.register(routePlayingGamesList)
  await fastify.register(routeGameServerCreate)
  await fastify.register(routeGameServerEdit)
  await fastify.register(routeGameServerList)
  await fastify.register(routeGameServerRemove)
  await fastify.register(routeGamesCreate)
  await fastify.register(routeGamesEdit)
  await fastify.register(routeGamesList)
  await fastify.register(routeGamesRemove)
  await fastify.register(routeTimetableCreate)
  await fastify.register(routeTimetableEdit)
  await fastify.register(routeTimetableList)
  await fastify.register(routeTimetableRemove)
}

export default routesRegister
