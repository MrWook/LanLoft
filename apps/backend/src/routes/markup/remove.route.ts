import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removeMarkupParamsSchema,
  removeMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/removeMarkup.schema'
import MarkupContentRepository from '../../db/repository/MarkupContent'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove markup entry',
    tags: ['markup'],
    params: removeMarkupParamsSchema,
    response: {
      200: removeMarkupPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'markupDelete' } },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      await markupContentRepository.remove(request.params.id)
    },
  )
}

export default routes
