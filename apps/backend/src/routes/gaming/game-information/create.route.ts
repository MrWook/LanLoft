import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import slugify from 'slugify'
import {
  createGameInformationBodySchema,
  createGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'
import isDuplicateEntry from '../../../db/isDuplicateEntry'

const SLUG_LANGUAGE_INDEX = 'uniqueSlugLanguage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create games entry',
    tags: ['games'],
    body: createGameInformationBodySchema,
    response: {
      200: createGameInformationPayloadSchema,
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

      const slug = slugify(request.body.name)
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
