import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { selectGameInformationSchema } from '../../../db/schema/independent/gameInformation'
import GameInformationRepository from '../../../db/repository/GameInformation'

const schema = {
  description: 'List games',
  tags: ['games'],
  querystring: Type.Object({
    language: Type.String(),
  }),
  response: {
    200: Type.Array(Type.Pick(selectGameInformationSchema, ['name', 'slug'])),
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/game-information',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'gameInformationList' },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      return await gameInformationRepository.findAllWithoutContentByLanguage(
        request.query.language,
      )
    },
  )
}

export default routes
