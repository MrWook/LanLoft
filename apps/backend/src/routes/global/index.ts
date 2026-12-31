import type { FastifyPluginAsync } from 'fastify'
import routeTypeList from './typeList'
import markupCreate from './markup/create'
import markupDetail from './markup/detail'
import markupEdit from './markup/edit'
import markupRemove from './markup/remove'
import filesCreate from './files/create'
import filesDetail from './files/detail'
import filesEdit from './files/edit'
import filesRemove from './files/remove'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeTypeList)
  await fastify.register(markupCreate)
  await fastify.register(markupDetail)
  await fastify.register(markupEdit)
  await fastify.register(markupRemove)
  await fastify.register(filesCreate)
  await fastify.register(filesDetail)
  await fastify.register(filesEdit)
  await fastify.register(filesRemove)
}

export default routesRegister
