import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  createGameServerBodySchema,
  createGameServerPayloadSchema,
} from '@repo/shared/src/api/gaming/gameServer/createGameServer.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import GamedigGameServerPoll from '../../../helper/GamedigGameServerPoll'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create game server entry',
    tags: ['GameServers'],
    body: createGameServerBodySchema,
    response: {
      200: createGameServerPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'gameServerCreate' } },
    async (request) => {
      const gameServersRepository = new GameServersRepository(fastify.db)

      // eslint-disable-next-line @typescript-eslint/no-confusing-void-expression
      const result = await gameServersRepository.create({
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

      return result
    },
  )
}

export default routes
