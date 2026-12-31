import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import {
  createdTeamPayloadSchema,
  signUpBodySchema,
} from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import {
  TOURNAMENT_TEAM_NAME_MAX_LENGTH,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import requireRequestUser from './helper/requireRequestUser'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { OPEN_STATUSES } from './helper/teamChangeStatuses'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Sign up for a tournament with a team of your own, a single player is the team',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    body: signUpBodySchema,
    response: {
      200: createdTeamPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/teams',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentJoin',
        liveUpdateTopics: [
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ATTENDEES,
        ],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'tournamentJoin')

      const tournament = await new TournamentRepository(fastify.db).findById(
        request.params.id,
      )
      if (!tournament) {
        throw fastify.customErrors.notFound({ origin: 'tournamentJoin' })
      }

      // A single player has no team to name, a username may be longer than a team name though
      const name =
        tournament.teamSize === 1
          ? user.username.slice(0, TOURNAMENT_TEAM_NAME_MAX_LENGTH)
          : request.body.name?.trim()
      if (!name) {
        throw fastify.customErrors.paramsInvalid({ origin: 'tournamentJoin' })
      }

      try {
        return await new TournamentTeamsRepository(fastify.db).createTeam(
          request.params.id,
          {
            name,
            status: TournamentTeamStatus.REGISTERED,
            members: [{ userId: user.userId }],
          },
          OPEN_STATUSES,
        )
      } catch (error) {
        return rethrowTournamentError(fastify, error, 'tournamentJoin')
      }
    },
  )
}

export default routes
