import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  mergeGamesBodySchema,
  mergeGamesResponseSchema,
} from '@repo/shared/src/api/admin/games/mergeGames.schema'
import GamesRepository from '../../../db/repository/Games'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Merge two game entries',
    tags: ['Games'],
    body: mergeGamesBodySchema,
    response: {
      200: mergeGamesResponseSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/merge',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gamesMerge',
        // the players of the ETI id, the servers of the GameDig id and the tournaments, game searches and downloads
        // of the source now show the merged game
        liveUpdateTopics: [
          LiveUpdateTopic.PLAYING,
          LiveUpdateTopic.GAME_SERVERS,
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.GAME_SEARCH,
          LiveUpdateTopic.DOWNLOADS,
        ],
      },
    },
    async (request) => {
      const { targetName, sourceName } = request.body
      const gamesRepository = new GamesRepository(fastify.db)

      const result = await gamesRepository.merge(targetName, sourceName)
      if (result === 'missing') {
        throw fastify.customErrors.gameDoesNotExists({ origin: 'gamesMerge' })
      }
      if (result === 'notMergeable') {
        throw fastify.customErrors.gamesNotMergeable({ origin: 'gamesMerge' })
      }

      return {
        success: true,
        message: 'Games merged successfully',
        mergedGame: {
          name: targetName,
          ...result.merged,
        },
      }
    },
  )
}

export default routes
