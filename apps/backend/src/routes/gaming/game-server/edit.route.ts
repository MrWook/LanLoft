import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editGameServerParamsSchema,
  editGameServerBodySchema,
  editGameServerPayloadSchema,
} from '@repo/shared/src/api/gaming/gameServer/editGameServer.schema'
import GameServersRepository from '../../../db/repository/GameServers'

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

      const isUpdated = await gameServersRepository.update(
        request.params.id,
        request.body,
      )
      if (!isUpdated) {
        throw fastify.customErrors.notFound({ origin: 'gameServerEdit' })
      }

      if (!request.body.customServer) {
        // not awaited, the server info is updated in the background; the route's own live update goes out before
        // it is in, the poll publishes another once it changed
        fastify.gameServerPoll?.pollNow().catch((error: unknown) => {
          fastify.log.error({ err: error }, 'Polling the game servers failed')
        })
      }

      return { id: request.params.id }
    },
  )
}

export default routes
