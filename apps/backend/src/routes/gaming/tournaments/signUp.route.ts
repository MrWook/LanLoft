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
import TournamentError from '../../../services/tournament/TournamentError'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import requireRequestUser from './helper/requireRequestUser'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { OPEN_STATUSES } from './helper/teamChangeStatuses'
import publishFeatureGroupChange from '../../../services/chat/publishFeatureGroupChange'

// A single player's team is named after their username, which may clash with a team's name or, cut to the length of a
// team name, with another long username, so the sign-up tries the name with a number after it
const SOLO_NAME_ATTEMPTS = 10

// The username cut to fit a team name, from the second attempt on with ` (2)`, ` (3)` … after it
const soloTeamName = (username: string, attempt: number) => {
  const suffix = attempt === 1 ? '' : ` (${attempt})`
  return (
    username.slice(0, TOURNAMENT_TEAM_NAME_MAX_LENGTH - suffix.length) + suffix
  )
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Sign up for a tournament with a team of your own, a single player is the team',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    body: signUpBodySchema,
    response: {
      200: createdTeamPayloadSchema,
      400: { $ref: 'HttpError' },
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

      const repository = new TournamentTeamsRepository(fastify.db)
      const createTeam = async (name: string) => {
        const { id, groupChange } = await repository.createTeam(
          request.params.id,
          {
            name,
            status: TournamentTeamStatus.REGISTERED,
            members: [{ userId: user.userId }],
          },
          OPEN_STATUSES,
        )
        publishFeatureGroupChange(fastify, groupChange)
        return { id }
      }

      const name = request.body.name?.trim()
      if (tournament.teamSize !== 1 && !name) {
        throw fastify.customErrors.paramsInvalid({ origin: 'tournamentJoin' })
      }

      try {
        if (name !== undefined && tournament.teamSize !== 1) {
          return await createTeam(name)
        }

        // A single player has no team to name
        for (let attempt = 1; ; attempt++) {
          try {
            return await createTeam(soloTeamName(user.username, attempt))
          } catch (error) {
            const isNameTaken =
              error instanceof TournamentError &&
              error.code === ErrorCodes.tournamentTeamNameTaken
            if (!isNameTaken || attempt === SOLO_NAME_ATTEMPTS) {
              throw error
            }
          }
        }
      } catch (error) {
        return rethrowTournamentError(fastify, error, 'tournamentJoin')
      }
    },
  )
}

export default routes
