import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { currentTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'
import {
  findLiveMatches,
  findOwnMatches,
  type CurrentTournamentData,
} from './helper/toMatchSummaries'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The matches of the running tournaments: the next ones of the user and the ones being played',
    tags: ['tournaments'],
    response: {
      200: currentTournamentsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/current',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'tournamentCurrent' },
    },
    async (request) => {
      const tournamentRepository = new TournamentRepository(fastify.db)
      const teamsRepository = new TournamentTeamsRepository(fastify.db)
      const matchesRepository = new TournamentMatchesRepository(fastify.db)

      const user = await findRequestUser(fastify.db, request)
      // A draft is never running, so there is no need to ask for the drafts
      const tournaments = await tournamentRepository.findAll(false)
      const entries: CurrentTournamentData[] = await Promise.all(
        tournaments
          .filter(
            (tournament) => tournament.status === TournamentStatus.RUNNING,
          )
          .map(async (tournament) => {
            const teams = await teamsRepository.findByTournament(tournament.id)
            const matches = await matchesRepository.findByTournament(
              tournament.id,
            )
            return { tournament, teams, matches }
          }),
      )

      return {
        ownMatches: user ? findOwnMatches(entries, user.userId) : [],
        liveMatches: findLiveMatches(entries, user?.userId ?? null),
      }
    },
  )
}

export default routes
