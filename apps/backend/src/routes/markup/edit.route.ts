import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  editMarkupParamsSchema,
  editMarkupBodySchema,
  editMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/editMarkup.schema'
import MarkupContentRepository from '../../db/repository/MarkupContent'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit markup entry',
    tags: ['markup'],
    params: editMarkupParamsSchema,
    body: editMarkupBodySchema,
    response: {
      200: editMarkupPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'markupEdit' } },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      await markupContentRepository.update(request.params.id, request.body)
    },
  )
}

export default routes
