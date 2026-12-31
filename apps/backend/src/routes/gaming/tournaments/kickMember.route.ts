import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamMemberParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import requireRequestUser from './helper/requireRequestUser'
import requireTeamCaptain from './helper/requireTeamCaptain'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { OPEN_STATUSES } from './helper/teamChangeStatuses'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a member from a team, which only its captain may do, and not themself (they leave instead)',
    tags: ['tournaments'],
    params: tournamentTeamMemberParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id/teams/:teamId/members/:memberId',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentTeamKick',
        liveUpdateTopics: [
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ATTENDEES,
        ],
      },
    },
    async (request) => {
      const { id, teamId, memberId } = request.params
      const user = requireRequestUser(fastify, request, 'tournamentTeamKick')
      const captain = await requireTeamCaptain(
        fastify,
        id,
        teamId,
        user.userId,
        'tournamentTeamKick',
      )
      if (captain.memberId === memberId) {
        throw fastify.customErrors.paramsInvalid({
          origin: 'tournamentTeamKick',
        })
      }

      // The member has to be one of this team, the captain has no say over the other teams. The captain is checked
      // again under the tournament's lock, as they may have left or handed the team on meanwhile
      try {
        const change = await new TournamentTeamsRepository(
          fastify.db,
        ).removeMember(id, memberId, OPEN_STATUSES, teamId, user.userId)
        publishFeatureGroupChange(fastify, change)
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentTeamKick')
      }
    },
  )
}

export default routes
