import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  mergeGamesBodySchema,
  mergeGamesResponseSchema,
} from '@repo/shared/src/api/admin/games/mergeGames.schema'
import GamesRepository from '../../../db/repository/Games'
import type { GamesTable } from '../../../db/schema/independent/games'

const hasOnlyGamedigId = (game: GamesTable) =>
  Boolean(game.gamedigId) && !game.etiId

const hasOnlyEtiId = (game: GamesTable) =>
  !game.gamedigId && Boolean(game.etiId)

// Two games can be merged when one only has a gamedig id and the other only an eti id
const canMerge = (target: GamesTable, source: GamesTable) =>
  (hasOnlyGamedigId(target) && hasOnlyEtiId(source)) ||
  (hasOnlyEtiId(target) && hasOnlyGamedigId(source))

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
        // the players of the ETI id, the servers of the GameDig id and the tournaments and game searches of the
        // source now show the merged game
        liveUpdateTopics: [
          LiveUpdateTopic.PLAYING,
          LiveUpdateTopic.GAME_SERVERS,
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.GAME_SEARCH,
        ],
      },
    },
    async (request) => {
      const { targetName, sourceName } = request.body
      const gamesRepository = new GamesRepository(fastify.db)

      const targetGame = await gamesRepository.findByName(targetName)
      const sourceGame = await gamesRepository.findByName(sourceName)

      if (!targetGame || !sourceGame) {
        throw fastify.customErrors.gameDoesNotExists({ origin: 'gamesMerge' })
      }
      if (!canMerge(targetGame, sourceGame)) {
        throw fastify.customErrors.gamesNotMergeable({ origin: 'gamesMerge' })
      }

      const mergeData = {
        gamedigId: targetGame.gamedigId ?? sourceGame.gamedigId,
        etiId: targetGame.etiId ?? sourceGame.etiId,
      }
      await gamesRepository.merge(targetName, sourceName, mergeData)

      return {
        success: true,
        message: 'Games merged successfully',
        mergedGame: {
          name: targetName,
          ...mergeData,
        },
      }
    },
  )
}

export default routes
