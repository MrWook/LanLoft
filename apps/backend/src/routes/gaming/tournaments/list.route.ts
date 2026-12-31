import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/listTournaments.schema'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import TournamentRepository from '../../../db/repository/Tournament'
import canEditTournaments from './helper/canEditTournaments'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the tournaments, the drafts only for those who edit',
    tags: ['tournaments'],
    response: {
      200: listTournamentsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'tournamentList' } },
    async (request) => {
      const tournamentRepository = new TournamentRepository(fastify.db)

      const user = await findRequestUser(fastify.db, request)
      const tournaments = await tournamentRepository.findAll(
        await canEditTournaments(fastify.db, user),
      )

      return tournaments.map((tournament) => ({
        id: tournament.id,
        name: tournament.name,
        gameName: tournament.gameName,
        gameEtiId: tournament.gameEtiId,
        mode: tournament.mode,
        status: tournament.status,
        startsAt: tournament.startsAt.toISOString(),
        teamSize: tournament.teamSize,
        maxTeams: tournament.maxTeams,
        teamCount: tournament.teamCount,
        matchSize: resolveTournamentSettings(
          tournament.mode,
          tournament.settings,
        ).matchSize,
      }))
    },
  )
}

export default routes
