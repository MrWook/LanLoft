import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'markupEdit',
        liveUpdateTopics: [LiveUpdateTopic.MARKUP],
      },
    },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      const existingEntry = await markupContentRepository.findByNameAndLanguage(
        request.body.name,
        request.body.language,
      )
      if (existingEntry && existingEntry.id !== request.params.id) {
        throw fastify.customErrors.markupAlreadyExists({
          origin: 'markupEdit',
        })
      }

      await markupContentRepository.update(request.params.id, request.body)
    },
  )
}

export default routes
