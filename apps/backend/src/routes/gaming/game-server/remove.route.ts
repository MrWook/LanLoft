import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeGameServerParamsSchema,
  removeGameServerPayloadSchema,
} from '@repo/shared/src/api/gaming/gameServer/removeGameServer.schema'
import GameServersRepository from '../../../db/repository/GameServers'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove game server entry',
    tags: ['GameServers'],
    params: removeGameServerParamsSchema,
    response: {
      200: removeGameServerPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameServerDelete',
        // The delete takes the server from the matches it was set for
        liveUpdateTopics: [
          LiveUpdateTopic.GAME_SERVERS,
          LiveUpdateTopic.TOURNAMENTS,
        ],
      },
    },
    async (request) => {
      const gameServersRepository = new GameServersRepository(fastify.db)
      const isRemoved = await gameServersRepository.remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'gameServerDelete' })
      }
    },
  )
}

export default routes
