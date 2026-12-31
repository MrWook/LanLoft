import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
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
    response: {
      200: removeGameInformationPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:slug',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'gameInformationDelete' },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      await gameInformationRepository.remove(request.params.slug, '')
    },
  )
}

export default routes
