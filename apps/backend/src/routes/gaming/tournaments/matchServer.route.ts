import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentMatchParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { matchServerBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import isMissingReference from '../../../db/isMissingReference'

const GAME_SERVER_FOREIGN_KEY =
  'tournamentMatches_gameServerId_gameServers_id_fkey'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set the game server a match is played on, null takes the server from the match',
    tags: ['tournaments'],
    params: tournamentMatchParamsSchema,
    body: matchServerBodySchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/matches/:matchId/server',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentMatchServer',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const { gameServerId } = request.body

      // A server that does not exist would fail on the foreign key of the match
      if (gameServerId !== null) {
        const gameServer = await new GameServersRepository(fastify.db).findById(
          gameServerId,
        )
        if (!gameServer) {
          throw fastify.customErrors.notFound({
            origin: 'tournamentMatchServer',
          })
        }
      }

      let isMatchFound: boolean
      try {
        isMatchFound = await new TournamentMatchesRepository(
          fastify.db,
        ).setGameServer(request.params.id, request.params.matchId, gameServerId)
      } catch (error) {
        // the server was removed after the check above
        if (isMissingReference(error, GAME_SERVER_FOREIGN_KEY)) {
          throw fastify.customErrors.gameServerNotFound({
            origin: 'tournamentMatchServer',
          })
        }
        throw error
      }
      if (!isMatchFound) {
        throw fastify.customErrors.notFound({ origin: 'tournamentMatchServer' })
      }
    },
  )
}

export default routes
