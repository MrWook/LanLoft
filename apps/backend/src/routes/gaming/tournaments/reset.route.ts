import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { resetTournament } from '../../../services/tournament/stateChanges'
import rethrowTournamentError from './helper/rethrowTournamentError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Take a started tournament back to the check-in, without its matches',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/reset',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentReset',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const matchesRepository = new TournamentMatchesRepository(fastify.db)

      try {
        await matchesRepository.applyChange(
          request.params.id,
          resetTournament,
          new Date(),
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentReset')
      }
    },
  )
}

export default routes
