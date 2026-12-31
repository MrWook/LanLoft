import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  listGameInformationQuerystringSchema,
  listGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List games',
    tags: ['games'],
    querystring: listGameInformationQuerystringSchema,
    response: {
      200: listGameInformationPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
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
