import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import slugify from 'slugify'
import {
  editGameInformationParamsSchema,
  editGameInformationBodySchema,
  editGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/editGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'
import isDuplicateEntry from '../../../db/isDuplicateEntry'

const SLUG_LANGUAGE_INDEX = 'uniqueSlugLanguage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit games entry',
    tags: ['games'],
    params: editGameInformationParamsSchema,
    body: editGameInformationBodySchema,
    response: {
      200: editGameInformationPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameInformationEdit',
        liveUpdateTopics: [LiveUpdateTopic.GAME_INFORMATION],
      },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      // the slug follows the name, so the page url matches the new name; the unique index decides, so two edits
      // at the same time can't both take a slug and language
      let updated: boolean
      try {
        updated = await gameInformationRepository.update(request.params.id, {
          name: request.body.name,
          slug: slugify(request.body.name),
          etiId: request.body.etiId ?? null,
        })
      } catch (error) {
        if (isDuplicateEntry(error, SLUG_LANGUAGE_INDEX)) {
          throw fastify.customErrors.gameInformationAlreadyExists({
            origin: 'gameInformationEdit',
          })
        }
        throw error
      }
      if (!updated) {
        throw fastify.customErrors.notFound({ origin: 'gameInformationEdit' })
      }

      return { id: request.params.id }
    },
  )
}

export default routes
