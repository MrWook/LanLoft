import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import ListsRepository from '../../../db/repository/List'
import { ListTypes } from '../../../db/schema/independent/list'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create rules entry',
    tags: ['rules'],
    body: Type.Object({
      language: Type.String(),
      text: Type.String(),
    }),
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/rules',
    { schema, config: { isPermissionNeeded: true, name: 'rulesCreate' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      return await listRepository.create({
        ...request.body,
        type: ListTypes.RULE,
      })
    },
  )
}

export default routes
