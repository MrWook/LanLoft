import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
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
      config: { isPermissionNeeded: true, name: 'gameInformationEdit' },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      // TODO make separated route to edit content
      await gameInformationRepository.updateName(
        request.params.id,
        request.body.name,
      )

      return { id: request.params.id }
    },
  )
}

export default routes
