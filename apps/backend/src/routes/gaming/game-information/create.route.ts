import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createGameInformationBodySchema,
  createGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import toGameInformationSlug from './helper/toGameInformationSlug'

const SLUG_LANGUAGE_INDEX = 'uniqueSlugLanguage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create games entry',
    tags: ['games'],
    body: createGameInformationBodySchema,
    response: {
      200: createGameInformationPayloadSchema,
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
        name: 'gameInformationCreate',
        liveUpdateTopics: [LiveUpdateTopic.GAME_INFORMATION],
      },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      const slug = toGameInformationSlug(request.body.name)
      if (!slug) {
        throw fastify.customErrors.gameInformationNameInvalid({
          origin: 'gameInformationCreate',
        })
      }
      // the unique index decides, so two creates at the same time can't both take a slug and language
      try {
        return await gameInformationRepository.create({
          ...request.body,
          slug,
          content: `# ${request.body.name}`,
        })
      } catch (error) {
        if (isDuplicateEntry(error, SLUG_LANGUAGE_INDEX)) {
          throw fastify.customErrors.gameInformationAlreadyExists({
            origin: 'gameInformationCreate',
          })
        }
        throw error
      }
    },
  )
}

export default routes
