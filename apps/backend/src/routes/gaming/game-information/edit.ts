import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertGameInformationSchema } from '../../../db/schema/independent/gameInformation'
import GameInformationRepository from '../../../db/repository/GameInformation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit games entry',
    tags: ['games'],
    params: Type.Object({
      id: Type.Number(),
    }),
    body: Type.Omit(insertGameInformationSchema, ['id']),
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/game-information/:id',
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
    },
  )
}

export default routes
