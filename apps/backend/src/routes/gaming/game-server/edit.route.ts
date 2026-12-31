import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  editGameServerParamsSchema,
  editGameServerBodySchema,
  editGameServerPayloadSchema,
} from '@repo/shared/src/api/gaming/gameServer/editGameServer.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import GamedigGameServerPoll from '../../../helper/GamedigGameServerPoll'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit game server entry',
    tags: ['GameServers'],
    params: editGameServerParamsSchema,
    body: editGameServerBodySchema,
    response: {
      200: editGameServerPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'gameServerEdit' } },
    async (request) => {
      const gameServersRepository = new GameServersRepository(fastify.db)

      // eslint-disable-next-line @typescript-eslint/no-confusing-void-expression
      await gameServersRepository.update(request.params.id, {
        ...request.body,
        port: request.body.port ?? '',
      })

      if (!request.body.customServer) {
        const gamedigGameServerPoll = new GamedigGameServerPoll(
          gameServersRepository,
        )
        // ignore promise as we just want to update it in the background
        // eslint-disable-next-line @typescript-eslint/no-floating-promises
        gamedigGameServerPoll.handlePolling()
      }

      return { id: request.params.id }
    },
  )
}

export default routes
