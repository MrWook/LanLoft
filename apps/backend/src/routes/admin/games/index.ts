import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import listRoute from './list.route'
import updateDataRoute from './updateData.route'
import mergeRoute from './merge.route'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  await fastify.register(listRoute)
  await fastify.register(updateDataRoute)
  await fastify.register(mergeRoute)
}

export default routes
