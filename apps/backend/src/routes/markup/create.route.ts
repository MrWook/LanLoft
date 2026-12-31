import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createMarkupBodySchema,
  createMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/createMarkup.schema'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import isDuplicateEntry from '../../db/isDuplicateEntry'

const NAME_LANGUAGE_INDEX = 'uniqueNameLanguage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create markup entry',
    tags: ['markup'],
    body: createMarkupBodySchema,
    response: {
      200: createMarkupPayloadSchema,
      400: { $ref: 'HttpError' },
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

      // the unique index decides, so two creates at the same time can't both take a name and language
      try {
        return await markupContentRepository.create(request.body)
      } catch (error) {
        if (isDuplicateEntry(error, NAME_LANGUAGE_INDEX)) {
          throw fastify.customErrors.markupAlreadyExists({
            origin: 'markupCreate',
          })
        }
        throw error
      }
    },
  )
}

export default routes
