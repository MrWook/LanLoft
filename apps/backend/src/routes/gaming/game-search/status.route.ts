import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  gameSearchParamsSchema,
  updateGameSearchStatusBodySchema,
} from '@repo/shared/src/api/gaming/gameSearch/updateGameSearchStatus.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import rethrowGameSearchError from '../../../services/gameSearch/rethrowGameSearchError'
import requireRequestUser from '../tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Start, reopen or end your own game search',
    tags: ['gameSearch'],
    params: gameSearchParamsSchema,
    body: updateGameSearchStatusBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/status',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameSearchUpdateStatus',
        liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
      },
    },
    async (request) => {
      const user = requireRequestUser(
        fastify,
        request,
        'gameSearchUpdateStatus',
      )

      try {
        await new GameSearchRepository(fastify.db).updateStatus(
          request.params.id,
          user.userId,
          request.body.status,
          new Date(),
        )
      } catch (error) {
        rethrowGameSearchError(fastify, error, 'gameSearchUpdateStatus')
      }
    },
  )
}

export default routes
