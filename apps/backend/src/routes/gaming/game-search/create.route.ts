import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createGameSearchBodySchema,
  createGameSearchPayloadSchema,
} from '@repo/shared/src/api/gaming/gameSearch/createGameSearch.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import rethrowGameSearchError from '../../../services/gameSearch/rethrowGameSearchError'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import notifyGameFollowers from '../../../services/notifications/notifyGameFollowers'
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

  // The search is stored already, so a failing lookup of the creator, or a creator who is gone, only drops the notice.
  const notifyCreated = async (userId: number, gameName: string) => {
    try {
      const creator = await new UsersRepository(fastify.db).findById(userId)
      if (!creator) {
        return
      }
      await notifyGameFollowers(fastify, {
        gameName,
        key: NotificationKey.FOLLOWED_GAME_SEARCH,
        params: {
          creator: creator.nickname ?? creator.username,
          game: gameName,
        },
        excludeUserIds: [userId],
      })
    } catch (error) {
      fastify.log.error({ err: error }, 'Notifying the game followers failed')
    }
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
        const { id, gameName } = await new GameSearchRepository(
          fastify.db,
        ).create(
          user.userId,
          { ...request.body, note: request.body.note.trim() },
          new Date(),
        )
        await notifyCreated(user.userId, gameName)
        return { id }
      } catch (error) {
        return rethrowGameSearchError(fastify, error, 'gameSearchCreate')
      }
    },
  )
}

export default routes
