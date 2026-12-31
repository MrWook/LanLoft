import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'markupDelete',
        liveUpdateTopics: [LiveUpdateTopic.MARKUP],
      },
    },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      const isRemoved = await markupContentRepository.remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'markupDelete' })
      }
    },
  )
}

export default routes
