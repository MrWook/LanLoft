import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { tournamentDetailsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import canEditTournaments from './helper/canEditTournaments'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'
import toTournamentDetails from './helper/toTournamentDetails'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'A tournament with its teams, matches and standings, a draft only for those who edit',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    response: {
      200: tournamentDetailsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:id',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'tournamentDetails' },
    },
    async (request) => {
      const tournamentRepository = new TournamentRepository(fastify.db)
      const teamsRepository = new TournamentTeamsRepository(fastify.db)
      const matchesRepository = new TournamentMatchesRepository(fastify.db)

      const user = await findRequestUser(fastify.db, request)
      const tournament = await tournamentRepository.findById(request.params.id)

      // A draft does not exist for those who may not edit it
      const isHidden =
        tournament?.status === TournamentStatus.DRAFT &&
        !(await canEditTournaments(fastify.db, user))
      if (!tournament || isHidden) {
        throw fastify.customErrors.notFound({ origin: 'tournamentDetails' })
      }

      return toTournamentDetails(
        tournament,
        await teamsRepository.findByTournament(tournament.id),
        await matchesRepository.findByTournament(tournament.id),
        user?.userId ?? null,
        await teamsRepository.captainSeatLabels(tournament.id),
      )
    },
  )
}

export default routes
