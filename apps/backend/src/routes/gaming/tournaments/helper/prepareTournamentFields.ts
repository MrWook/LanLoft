import type { FastifyInstance } from 'fastify'
import type { CreateTournamentBodySchema } from '@repo/shared/src/api/gaming/tournaments/createTournament.schema'
import { validateTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import GamesRepository from '../../../../db/repository/Games'
import type { TournamentsTable } from '../../../../db/schema/tournament/tournaments'

export type TournamentFields = Pick<
  TournamentsTable,
  | 'name'
  | 'gameName'
  | 'mode'
  | 'startsAt'
  | 'teamSize'
  | 'minTeamSize'
  | 'maxTeams'
  | 'description'
  | 'rules'
  | 'settings'
>

// The body of the create and the edit route as it is stored: trimmed, once it is known to describe a tournament that
// can be played and to name a game of the games list
const prepareTournamentFields = async (
  fastify: FastifyInstance,
  body: CreateTournamentBodySchema,
  origin: string,
): Promise<TournamentFields> => {
  if (
    body.minTeamSize > body.teamSize ||
    !validateTournamentSettings(body.mode, body.settings)
  ) {
    throw fastify.customErrors.tournamentSettingsInvalid({ origin })
  }

  if (body.gameName !== null) {
    const game = await new GamesRepository(fastify.db).findByName(body.gameName)
    if (!game) {
      throw fastify.customErrors.gameDoesNotExists({ origin })
    }
  }

  return {
    name: body.name.trim(),
    gameName: body.gameName,
    mode: body.mode,
    startsAt: new Date(body.startsAt),
    teamSize: body.teamSize,
    minTeamSize: body.minTeamSize,
    maxTeams: body.maxTeams,
    description: body.description.trim(),
    rules: body.rules.trim(),
    settings: body.settings,
  }
}

export default prepareTournamentFields
