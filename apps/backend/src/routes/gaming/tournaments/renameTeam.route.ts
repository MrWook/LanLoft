import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { renameTeamBodySchema } from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import requireRequestUser from './helper/requireRequestUser'
import requireTeamCaptain from './helper/requireTeamCaptain'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { OPEN_STATUSES } from './helper/teamChangeStatuses'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Rename a team, which only its captain may do',
    tags: ['tournaments'],
    params: tournamentTeamParamsSchema,
    body: renameTeamBodySchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/teams/:teamId',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentTeamRename',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'tournamentTeamRename')
      await requireTeamCaptain(
        fastify,
        request.params.id,
        request.params.teamId,
        user.userId,
        'tournamentTeamRename',
      )

      try {
        await new TournamentTeamsRepository(fastify.db).updateTeam(
          request.params.id,
          request.params.teamId,
          { name: request.body.name.trim() },
          OPEN_STATUSES,
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentTeamRename')
      }
    },
  )
}

export default routes
