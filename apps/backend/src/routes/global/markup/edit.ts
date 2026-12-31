import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertMarkupContentSchema } from '../../../db/schema/independent/markupContent'
import MarkupContentRepository from '../../../db/repository/MarkupContent'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit markup entry',
    tags: ['markup'],
    params: Type.Object({
      id: Type.Number(),
    }),
    body: insertMarkupContentSchema,
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/markup/:id',
    { schema, config: { isPermissionNeeded: true, name: 'markupEdit' } },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      await markupContentRepository.update(request.params.id, request.body)
    },
  )
}

export default routes
