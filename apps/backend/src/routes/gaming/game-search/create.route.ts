import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createGameSearchBodySchema,
  createGameSearchPayloadSchema,
} from '@repo/shared/src/api/gaming/gameSearch/createGameSearch.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import rethrowGameSearchError from '../../../services/gameSearch/rethrowGameSearchError'
import requireRequestUser from '../tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Post a game search of your own',
    tags: ['gameSearch'],
    body: createGameSearchBodySchema,
    response: {
      200: createGameSearchPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameSearchCreate',
        liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'gameSearchCreate')

      try {
        return await new GameSearchRepository(fastify.db).create(
          user.userId,
          { ...request.body, note: request.body.note.trim() },
          new Date(),
        )
      } catch (error) {
        return rethrowGameSearchError(fastify, error, 'gameSearchCreate')
      }
    },
  )
}

export default routes
