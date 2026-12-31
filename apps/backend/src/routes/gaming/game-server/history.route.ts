import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  GAME_SERVER_HISTORY_DEFAULT_HOURS,
  GAME_SERVER_HISTORY_MAX_HOURS,
  gameServerHistoryParamsSchema,
  gameServerHistoryPayloadSchema,
  gameServerHistoryQuerySchema,
} from '@repo/shared/src/api/gaming/gameServer/gameServerHistory.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import GameServerStatusEventsRepository from '../../../db/repository/GameServerStatusEvents'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The status changes of a game server in the last hours',
    tags: ['GameServers'],
    params: gameServerHistoryParamsSchema,
    querystring: gameServerHistoryQuerySchema,
    response: {
      200: gameServerHistoryPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/:id/history',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'gameServerHistory' },
    },
    async (request) => {
      const { id } = request.params
      const server = await new GameServersRepository(fastify.db).findById(id)
      if (!server) {
        throw fastify.customErrors.notFound({ origin: 'gameServerHistory' })
      }

      // A value out of range is clamped instead of refused, so the page never has to know the limits.
      const hours = Math.min(
        Math.max(request.query.hours ?? GAME_SERVER_HISTORY_DEFAULT_HOURS, 1),
        GAME_SERVER_HISTORY_MAX_HOURS,
      )
      const since = new Date(Date.now() - hours * 60 * 60 * 1000)
      const eventsRepository = new GameServerStatusEventsRepository(fastify.db)
      const [events, before] = await Promise.all([
        eventsRepository.findSince(id, since),
        eventsRepository.findLastBefore(id, since),
      ])

      return {
        events: events.map((event) => ({
          online: event.online,
          at: event.at.toISOString(),
        })),
        onlineBefore: before?.online ?? null,
      }
    },
  )
}

export default routes
