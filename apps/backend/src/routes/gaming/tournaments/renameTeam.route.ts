import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { renameTeamBodySchema } from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import requireRequestUser from './helper/requireRequestUser'
import requireTeamCaptain from './helper/requireTeamCaptain'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { OPEN_STATUSES } from './helper/teamChangeStatuses'
import { publishFeatureGroupRename } from '../../../services/chat/publishFeatureGroupChange'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Rename a team, which only its captain may do. A single player has no team name to choose.',
    tags: ['tournaments'],
    params: tournamentTeamParamsSchema,
    body: renameTeamBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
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

      // A team of one shows its player's name, the admin may still rename it
      const tournament = await new TournamentRepository(fastify.db).findById(
        request.params.id,
      )
      if (!tournament) {
        throw fastify.customErrors.notFound({ origin: 'tournamentTeamRename' })
      }
      if (tournament.teamSize === 1) {
        throw fastify.customErrors.accessDenied({
          origin: 'tournamentTeamRename',
        })
      }

      try {
        const conversationId = await new TournamentTeamsRepository(
          fastify.db,
        ).updateTeam(
          request.params.id,
          request.params.teamId,
          { name: request.body.name.trim() },
          OPEN_STATUSES,
          // checked again under the tournament's lock, as the captain may have left or handed the team on meanwhile
          user.userId,
        )
        await publishFeatureGroupRename(fastify, conversationId)
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentTeamRename')
      }
    },
  )
}

export default routes
