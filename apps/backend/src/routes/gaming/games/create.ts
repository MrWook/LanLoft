import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import ListsRepository from '../../../db/repository/List'
import { insertListsSchema } from '../../../db/schema/independent/list'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create games entry',
    tags: ['games'],
    body: insertListsSchema,
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/games',
    { schema, config: { isPermissionNeeded: true, name: 'gamesCreate' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      return await listRepository.create(request.body)
    },
  )
}

export default routes
