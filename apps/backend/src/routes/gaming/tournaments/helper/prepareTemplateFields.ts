import type { FastifyInstance } from 'fastify'
import type { TournamentTemplateBodySchema } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import { validateTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import GamesRepository from '../../../../db/repository/Games'
import type { TournamentTemplateFields } from '../../../../db/repository/TournamentTemplates'

// The body of the create and the edit route of a template as it is stored: trimmed, once it is known to describe a
// tournament that can be played and to name a game of the games list. The edit validates it again, since a mode may
// accept fewer settings than the version that saved the template did.
const prepareTemplateFields = async (
  fastify: FastifyInstance,
  body: TournamentTemplateBodySchema,
  origin: string,
): Promise<TournamentTemplateFields> => {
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
    teamSize: body.teamSize,
    minTeamSize: body.minTeamSize,
    maxTeams: body.maxTeams,
    description: body.description.trim(),
    rules: body.rules.trim(),
    settings: body.settings,
    startOffsetMinutes: body.startOffsetMinutes,
  }
}

export default prepareTemplateFields
