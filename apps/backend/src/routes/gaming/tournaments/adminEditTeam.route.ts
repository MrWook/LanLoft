import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { adminEditTeamBodySchema } from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { ANY_STATUS, OPEN_STATUSES } from './helper/teamChangeStatuses'
import { publishFeatureGroupRename } from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Rename a team in any status of the tournament and check it in or out while the sign-ups are open',
    tags: ['tournaments'],
    params: tournamentTeamParamsSchema,
    body: adminEditTeamBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/admin/teams/:teamId',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentTeamEdit',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const { id, teamId } = request.params
      const { name, checkedIn } = request.body
      const teamsRepository = new TournamentTeamsRepository(fastify.db)

      // The rename goes first: a taken name is the likelier refusal, and it leaves the check-in alone
      try {
        if (name !== undefined) {
          const conversationId = await teamsRepository.updateTeam(
            id,
            teamId,
            { name: name.trim() },
            ANY_STATUS,
          )
          await publishFeatureGroupRename(fastify, conversationId)
        }
        if (checkedIn !== undefined) {
          await teamsRepository.setCheckedIn(
            id,
            teamId,
            checkedIn,
            OPEN_STATUSES,
          )
        }
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentTeamEdit')
      }
    },
  )
}

export default routes
