import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { checkInBodySchema } from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import requireRequestUser from './helper/requireRequestUser'
import rethrowTournamentError from './helper/rethrowTournamentError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Check your team in for the tournament, or out again',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    body: checkInBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/check-in',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentCheckIn',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'tournamentCheckIn')
      const teamsRepository = new TournamentTeamsRepository(fastify.db)

      const membership = await teamsRepository.findMembership(
        request.params.id,
        user.userId,
      )
      if (!membership) {
        throw fastify.customErrors.tournamentNotSignedUp({
          origin: 'tournamentCheckIn',
        })
      }

      try {
        await teamsRepository.setCheckedIn(
          request.params.id,
          membership.teamId,
          request.body.checkedIn,
          [TournamentStatus.CHECK_IN],
          user.userId,
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentCheckIn')
      }
    },
  )
}

export default routes
