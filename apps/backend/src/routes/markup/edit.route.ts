import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editMarkupParamsSchema,
  editMarkupBodySchema,
  editMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/editMarkup.schema'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import isDuplicateEntry from '../../db/isDuplicateEntry'

const NAME_LANGUAGE_INDEX = 'uniqueNameLanguage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit markup entry',
    tags: ['markup'],
    params: editMarkupParamsSchema,
    body: editMarkupBodySchema,
    response: {
      200: editMarkupPayloadSchema,
      400: { $ref: 'HttpError' },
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

      // the unique index decides, so two edits at the same time can't both take a name and language
      let updated: boolean
      try {
        updated = await markupContentRepository.update(
          request.params.id,
          request.body,
        )
      } catch (error) {
        if (isDuplicateEntry(error, NAME_LANGUAGE_INDEX)) {
          throw fastify.customErrors.markupAlreadyExists({
            origin: 'markupEdit',
          })
        }
        throw error
      }
      if (!updated) {
        throw fastify.customErrors.notFound({ origin: 'markupEdit' })
      }

      return { id: request.params.id }
    },
  )
}

export default routes
