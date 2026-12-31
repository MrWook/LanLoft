import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { detailsGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/detailsGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Details of a game',
    tags: ['games'],
    params: Type.Object({
      slug: Type.String(),
    }),
    querystring: Type.Object({
      language: Type.String(),
    }),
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
        request.query.language,
      )
      if (!game) {
        throw fastify.customErrors.notFound({
          origin: 'getGameDetails',
        })
      }
      return game
    },
  )
}

export default routes
