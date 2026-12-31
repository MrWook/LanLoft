import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeGameInformationParamsSchema,
  removeGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/removeGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove games entry',
    tags: ['games'],
    params: removeGameInformationParamsSchema,
    querystring: Type.Object({
      language: Type.String(),
    }),
    response: {
      200: removeGameInformationPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:slug',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameInformationDelete',
        liveUpdateTopics: [LiveUpdateTopic.GAME_INFORMATION],
      },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      await gameInformationRepository.remove(
        request.params.slug,
        request.query.language,
      )
    },
  )
}

export default routes
