import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import requireRequestUser from './helper/requireRequestUser'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { OPEN_STATUSES } from './helper/teamChangeStatuses'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Join a team of a tournament that has a free slot',
    tags: ['tournaments'],
    params: tournamentTeamParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/teams/:teamId/join',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentTeamJoin',
        liveUpdateTopics: [
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ATTENDEES,
        ],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'tournamentTeamJoin')

      try {
        const change = await new TournamentTeamsRepository(
          fastify.db,
        ).addMember(
          request.params.id,
          request.params.teamId,
          { userId: user.userId },
          OPEN_STATUSES,
        )
        publishFeatureGroupChange(fastify, change)
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentTeamJoin')
      }
    },
  )
}

export default routes
