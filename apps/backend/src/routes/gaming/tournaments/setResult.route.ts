import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentMatchParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { reportResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { setResult } from '../../../services/tournament/stateChanges'
import rethrowTournamentError from './helper/rethrowTournamentError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set the result of a match whatever it waits for, or correct the result of a finished match',
    tags: ['tournaments'],
    params: tournamentMatchParamsSchema,
    body: reportResultBodySchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/matches/:matchId/result',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentSetResult',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const matchesRepository = new TournamentMatchesRepository(fastify.db)

      try {
        await matchesRepository.applyChange(
          request.params.id,
          (state) =>
            setResult(
              state,
              String(request.params.matchId),
              request.body.teams,
            ),
          new Date(),
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentSetResult')
      }
    },
  )
}

export default routes
