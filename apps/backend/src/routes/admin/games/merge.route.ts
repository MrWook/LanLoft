import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  mergeGamesBodySchema,
  mergeGamesResponseSchema,
} from '@repo/shared/src/api/admin/games/mergeGames.schema'
import GamesRepository from '../../../db/repository/Games'
import ensureError from '../../../helper/ensureError'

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
    { schema, config: { isPermissionNeeded: true, name: 'gamesMerge' } },
    async (request) => {
      const { targetName, sourceName } = request.body
      const gamesRepository = new GamesRepository(fastify.db)

      try {
        // Find both games
        const targetGame = await gamesRepository.findByName(targetName)
        const sourceGame = await gamesRepository.findByName(sourceName)

        if (!targetGame || !sourceGame) {
          return {
            success: false,
            message: 'One or both games not found',
          }
        }

        // Validate merge conditions
        const targetHasOnlyGamedig = targetGame.gamedigId && !targetGame.etiId
        const targetHasOnlyEti = !targetGame.gamedigId && targetGame.etiId
        const sourceHasOnlyGamedig = sourceGame.gamedigId && !sourceGame.etiId
        const sourceHasOnlyEti = !sourceGame.gamedigId && sourceGame.etiId

        if (
          !(
            (targetHasOnlyGamedig && sourceHasOnlyEti) ||
            (targetHasOnlyEti && sourceHasOnlyGamedig)
          )
        ) {
          return {
            success: false,
            message:
              'Games can only be merged if one has only gamedigId and the other has only etiId',
          }
        }

        // Merge the data
        const mergeData = {
          gamedigId: targetGame.gamedigId ?? sourceGame.gamedigId,
          etiId: targetGame.etiId ?? sourceGame.etiId,
        }

        await gamesRepository.merge(targetName, mergeData)
        await gamesRepository.remove(sourceName)

        // Get the merged game
        const mergedGame = await gamesRepository.findByName(targetName)

        return {
          success: true,
          message: 'Games merged successfully',
          mergedGame: mergedGame
            ? {
                name: mergedGame.name,
                gamedigId: mergedGame.gamedigId,
                etiId: mergedGame.etiId,
              }
            : undefined,
        }
      } catch (unknownError) {
        const error = ensureError(unknownError)
        return {
          success: false,
          message: `Failed to merge games: ${error.message}`,
        }
      }
    },
  )
}

export default routes
