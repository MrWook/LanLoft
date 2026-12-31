import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import GameInformationRepository from '../../../db/repository/GameInformation'
import { selectGameInformationSchema } from '../../../db/schema/independent/gameInformation'

const schema = {
  description: 'Details of a game',
  tags: ['games'],
  params: Type.Object({
    slug: Type.String(),
    language: Type.String(),
  }),
  response: {
    200: selectGameInformationSchema,
    404: { $ref: 'HttpError' },
  },
}

// TODO we probably need to get this by a slugifyed url so we need a separated table?
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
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
