import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertListsSchema } from '@repo/shared/src/db/schema/independent/list'
import ListsRepository from '../../../db/repository/List'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit rules entry',
    tags: ['rules'],
    params: Type.Object({
      id: Type.Number(),
    }),
    body: Type.Omit(insertListsSchema, ['id']),
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'rulesEdit' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      await listRepository.update(request.params.id, request.body)
    },
  )
}

export default routes
