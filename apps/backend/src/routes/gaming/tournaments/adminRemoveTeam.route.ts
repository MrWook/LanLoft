import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { ADMIN_OPEN_STATUSES } from './helper/teamChangeStatuses'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a team with its members from a tournament that has not started',
    tags: ['tournaments'],
    params: tournamentTeamParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id/admin/teams/:teamId',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentTeamRemove',
        liveUpdateTopics: [
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ATTENDEES,
        ],
      },
    },
    async (request) => {
      try {
        await new TournamentTeamsRepository(fastify.db).removeTeam(
          request.params.id,
          request.params.teamId,
          ADMIN_OPEN_STATUSES,
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentTeamRemove')
      }
    },
  )
}

export default routes
