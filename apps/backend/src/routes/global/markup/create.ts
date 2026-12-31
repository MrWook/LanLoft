import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertMarkupContentSchema } from '../../../db/schema/independent/markupContent'
import MarkupContentRepository from '../../../db/repository/MarkupContent'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create markup entry',
    tags: ['markup'],
    body: Type.Omit(insertMarkupContentSchema, ['id']),
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/markup',
    { schema, config: { isPermissionNeeded: true, name: 'markupCreate' } },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      return await markupContentRepository.create(request.body)
    },
  )
}

export default routes
