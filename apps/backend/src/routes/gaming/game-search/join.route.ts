import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { gameSearchParamsSchema } from '@repo/shared/src/api/gaming/gameSearch/updateGameSearchStatus.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import rethrowGameSearchError from '../../../services/gameSearch/rethrowGameSearchError'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'
import requireRequestUser from '../tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Join a game search that is open',
    tags: ['gameSearch'],
    params: gameSearchParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/players/me',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameSearchJoin',
        liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'gameSearchJoin')

      try {
        const change = await new GameSearchRepository(fastify.db).join(
          request.params.id,
          user.userId,
          new Date(),
        )
        publishFeatureGroupChange(fastify, change)
      } catch (error) {
        rethrowGameSearchError(fastify, error, 'gameSearchJoin')
      }
    },
  )
}

export default routes
