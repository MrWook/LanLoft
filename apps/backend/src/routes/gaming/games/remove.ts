import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import ListsRepository from '../../../db/repository/List'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const schema = {
  description: 'Remove games entry',
  tags: ['games'],
  params: Type.Object({
    id: Type.Number(),
  }),
  response: {
    200: emptyResponseTypebox,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.delete(
    '/games/:id',
    { schema, config: { isPermissionNeeded: true, name: 'gamesDelete' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      await listRepository.remove(request.params.id)
    },
  )
}

export default routes
