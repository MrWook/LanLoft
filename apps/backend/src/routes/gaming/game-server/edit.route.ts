import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameServerEdit',
        liveUpdateTopics: [LiveUpdateTopic.GAME_SERVERS],
      },
    },
    async (request) => {
      const gameServersRepository = new GameServersRepository(fastify.db)

      await gameServersRepository.update(request.params.id, {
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

      return { id: request.params.id }
    },
  )
}

export default routes
