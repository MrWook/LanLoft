import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  detailsGameInformationParamsSchema,
  detailsGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/detailsGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Details of a game',
    tags: ['games'],
    params: detailsGameInformationParamsSchema,
    response: {
      200: detailsGameInformationPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/:slug',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'gameInformationDetails' },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      const game = await gameInformationRepository.findBySlugAndLanguage(
        request.params.slug,
        request.params.language,
      )
      if (game) {
        throw fastify.customErrors.notFound({
          origin: 'getGameDetails',
        })
      }
      return game
    },
  )
}

export default routes
