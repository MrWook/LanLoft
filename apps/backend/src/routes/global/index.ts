import type { FastifyPluginAsync } from 'fastify'
import routeTypeList from './typeList'
import markupCreate from './markup/create'
import markupDetail from './markup/detail'
import markupEdit from './markup/edit'
import markupRemove from './markup/remove'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeTypeList)
  await fastify.register(markupCreate)
  await fastify.register(markupDetail)
  await fastify.register(markupEdit)
  await fastify.register(markupRemove)
}

export default routesRegister
