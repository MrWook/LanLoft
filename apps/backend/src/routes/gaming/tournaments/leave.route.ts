import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import requireRequestUser from './helper/requireRequestUser'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { OPEN_STATUSES } from './helper/teamChangeStatuses'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Leave your team of a tournament that has not started',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/leave',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentLeave',
        liveUpdateTopics: [
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ATTENDEES,
        ],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'tournamentLeave')
      const teamsRepository = new TournamentTeamsRepository(fastify.db)

      const membership = await teamsRepository.findMembership(
        request.params.id,
        user.userId,
      )
      if (!membership) {
        throw fastify.customErrors.tournamentNotSignedUp({
          origin: 'tournamentLeave',
        })
      }

      try {
        const change = await teamsRepository.removeMember(
          request.params.id,
          membership.memberId,
          OPEN_STATUSES,
        )
        publishFeatureGroupChange(fastify, change)
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentLeave')
      }
    },
  )
}

export default routes
