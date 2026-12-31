import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { adminAddMemberBodySchema } from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import resolveTeamMembers from './helper/resolveTeamMembers'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { ADMIN_OPEN_STATUSES } from './helper/teamChangeStatuses'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Add a user or a guest to a team of a tournament that has not started',
    tags: ['tournaments'],
    params: tournamentTeamParamsSchema,
    body: adminAddMemberBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/admin/teams/:teamId/members',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentMemberAdd',
        liveUpdateTopics: [
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ATTENDEES,
        ],
      },
    },
    async (request) => {
      const [member] = await resolveTeamMembers(
        fastify,
        [request.body],
        'tournamentMemberAdd',
      )

      try {
        const change = await new TournamentTeamsRepository(
          fastify.db,
        ).addMember(
          request.params.id,
          request.params.teamId,
          member,
          ADMIN_OPEN_STATUSES,
        )
        publishFeatureGroupChange(fastify, change)
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentMemberAdd')
      }
    },
  )
}

export default routes
