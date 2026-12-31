import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createMarkupBodySchema,
  createMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/createMarkup.schema'
import MarkupContentRepository from '../../db/repository/MarkupContent'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create markup entry',
    tags: ['markup'],
    body: createMarkupBodySchema,
    response: {
      200: createMarkupPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'markupCreate',
        liveUpdateTopics: [LiveUpdateTopic.MARKUP],
      },
    },
    async (request) => {
      const markupContentRepository = new MarkupContentRepository(fastify.db)

      const existingEntry = await markupContentRepository.findByNameAndLanguage(
        request.body.name,
        request.body.language,
      )
      if (existingEntry) {
        throw fastify.customErrors.markupAlreadyExists({
          origin: 'markupCreate',
        })
      }

      return await markupContentRepository.create(request.body)
    },
  )
}

export default routes
