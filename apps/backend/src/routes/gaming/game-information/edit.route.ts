import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import slugify from 'slugify'
import {
  editGameInformationParamsSchema,
  editGameInformationBodySchema,
  editGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/editGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'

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

      const entry = await gameInformationRepository.findById(request.params.id)
      if (!entry) {
        throw fastify.customErrors.notFound({ origin: 'gameInformationEdit' })
      }

      // the slug follows the name, so the page url matches the new name
      const slug = slugify(request.body.name)
      const existingEntry =
        await gameInformationRepository.findBySlugAndLanguage(
          slug,
          entry.language,
        )
      if (existingEntry && existingEntry.id !== entry.id) {
        throw fastify.customErrors.gameInformationAlreadyExists({
          origin: 'gameInformationEdit',
        })
      }

      await gameInformationRepository.update(request.params.id, {
        name: request.body.name,
        slug,
        etiId: request.body.etiId ?? null,
      })

      return { id: request.params.id }
    },
  )
}

export default routes
