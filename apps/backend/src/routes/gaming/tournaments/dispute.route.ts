import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentMatchParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { disputeResult } from '../../../services/tournament/stateChanges'
import requireRequestUser from './helper/requireRequestUser'
import rethrowTournamentError from './helper/rethrowTournamentError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Dispute the result the other team reported, which then waits for an admin to set the result',
    tags: ['tournaments'],
    params: tournamentMatchParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/matches/:matchId/dispute',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentDisputeResult',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const user = requireRequestUser(
        fastify,
        request,
        'tournamentDisputeResult',
      )
      const matchesRepository = new TournamentMatchesRepository(fastify.db)

      try {
        await matchesRepository.applyChange(
          request.params.id,
          (state) =>
            disputeResult(state, String(request.params.matchId), user.userId),
          new Date(),
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentDisputeResult')
      }
    },
  )
}

export default routes
