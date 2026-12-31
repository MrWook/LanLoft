import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { gameSearchParamsSchema } from '@repo/shared/src/api/gaming/gameSearch/updateGameSearchStatus.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a game search with its players',
    tags: ['gameSearch'],
    params: gameSearchParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameSearchRemove',
        liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
      },
    },
    async (request) => {
      const isRemoved = await new GameSearchRepository(fastify.db).remove(
        request.params.id,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'gameSearchRemove' })
      }
    },
  )
}

export default routes
