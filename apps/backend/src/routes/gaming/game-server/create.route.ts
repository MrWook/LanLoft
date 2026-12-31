import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameServerCreate',
        liveUpdateTopics: [LiveUpdateTopic.GAME_SERVERS],
      },
    },
    async (request) => {
      const gameServersRepository = new GameServersRepository(fastify.db)

      const result = await gameServersRepository.create({
        ...request.body,
        port: request.body.port ?? '',
      })

      if (!request.body.customServer) {
        const gamedigGameServerPoll = new GamedigGameServerPoll(
          gameServersRepository,
        )

        // not awaited, the server info is updated in the background
        gamedigGameServerPoll.handlePolling().catch((error: unknown) => {
          fastify.log.error({ err: error }, 'Polling the game servers failed')
        })
      }

      return result
    },
  )
}

export default routes
