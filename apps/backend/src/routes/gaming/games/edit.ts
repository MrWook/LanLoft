import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertListsSchema } from '../../../db/schema/independent/list'
import ListsRepository from '../../../db/repository/List'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit games entry',
    tags: ['games'],
    params: Type.Object({
      id: Type.Number(),
    }),
    body: insertListsSchema,
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/games/:id',
    { schema, config: { isPermissionNeeded: true, name: 'gamesEdit' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      await listRepository.update(request.params.id, request.body)
    },
  )
}

export default routes
