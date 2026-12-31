import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editMarkupParamsSchema,
  editMarkupBodySchema,
  editMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/editMarkup.schema'
import MarkupContentRepository, {
  type UpdateResult,
} from '../../db/repository/MarkupContent'
import isDuplicateEntry from '../../db/isDuplicateEntry'
import {
  findDroppedImagePaths,
  removeUnusedMarkupImages,
} from '../../services/markup/markupImages'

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
      409: { $ref: 'HttpError' },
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

      const { version, ...fields } = request.body
      // The text before the save names the images it may drop; the check after the commit decides, so an older read
      // only adds a path to look at.
      const before = await markupContentRepository.findById(request.params.id)
      // the unique index decides, so two edits at the same time can't both take a name and language
      let result: UpdateResult
      try {
        result = await markupContentRepository.update(
          request.params.id,
          fields,
          version,
        )
      } catch (error) {
        if (isDuplicateEntry(error, NAME_LANGUAGE_INDEX)) {
          throw fastify.customErrors.markupAlreadyExists({
            origin: 'markupEdit',
          })
        }
        throw error
      }
      if (result === 'notFound') {
        throw fastify.customErrors.notFound({ origin: 'markupEdit' })
      }
      if (result === 'changed') {
        throw fastify.customErrors.markupChanged({ origin: 'markupEdit' })
      }
      await removeUnusedMarkupImages(
        fastify,
        findDroppedImagePaths(before?.content, fields.content),
      )

      return { id: request.params.id, version: version + 1 }
    },
  )
}

export default routes
