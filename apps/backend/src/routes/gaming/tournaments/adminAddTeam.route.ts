import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import {
  adminAddTeamBodySchema,
  createdTeamPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import { TournamentTeamStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import resolveTeamMembers from './helper/resolveTeamMembers'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { ADMIN_OPEN_STATUSES } from './helper/teamChangeStatuses'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Add a team of users and guests to a tournament that has not started',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    body: adminAddTeamBodySchema,
    response: {
      200: createdTeamPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/admin/teams',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentTeamAdd',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const members = await resolveTeamMembers(
        fastify,
        request.body.members,
        'tournamentTeamAdd',
      )

      // Guests can't check in themselves, a team of guests counts as checked in
      const isOnlyGuests = members.every((member) => 'guestName' in member)

      try {
        const { id, groupChange } = await new TournamentTeamsRepository(
          fastify.db,
        ).createTeam(
          request.params.id,
          {
            name: request.body.name.trim(),
            status: isOnlyGuests
              ? TournamentTeamStatus.CHECKED_IN
              : TournamentTeamStatus.REGISTERED,
            members,
          },
          ADMIN_OPEN_STATUSES,
        )
        publishFeatureGroupChange(fastify, groupChange)
        return { id }
      } catch (error) {
        return rethrowTournamentError(fastify, error, 'tournamentTeamAdd')
      }
    },
  )
}

export default routes
