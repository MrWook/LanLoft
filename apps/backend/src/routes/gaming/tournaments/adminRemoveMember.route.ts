import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentMemberParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { ADMIN_OPEN_STATUSES } from './helper/teamChangeStatuses'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a member from the team of a tournament that has not started',
    tags: ['tournaments'],
    params: tournamentMemberParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id/admin/members/:memberId',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentMemberRemove',
        liveUpdateTopics: [
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ATTENDEES,
        ],
      },
    },
    async (request) => {
      try {
        const change = await new TournamentTeamsRepository(
          fastify.db,
        ).removeMember(
          request.params.id,
          request.params.memberId,
          ADMIN_OPEN_STATUSES,
        )
        publishFeatureGroupChange(fastify, change)
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentMemberRemove')
      }
    },
  )
}

export default routes
