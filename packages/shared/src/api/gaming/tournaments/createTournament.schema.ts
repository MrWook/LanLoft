import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  tournamentDescriptionTypebox,
  tournamentNameTypebox,
  tournamentRulesTypebox,
} from './tournamentFields.schema'
import { tournamentSettingsTypebox } from './tournamentSettings'
import { GAME_NAME_MAX_LENGTH } from '../../admin/games/listGames.schema'
import {
  TOURNAMENT_MAX_TEAMS,
  TOURNAMENT_MAX_TEAM_SIZE,
  TOURNAMENT_MIN_TEAMS,
  TournamentMode,
} from './tournamentTypes'

const teamSizeTypebox = Type.Integer({
  minimum: 1,
  maximum: TOURNAMENT_MAX_TEAM_SIZE,
})

// What an admin sets of a tournament, the status and the creation date are not theirs to set. The edit takes the
// same body plus the tournament the form was filled with.
export const createTournamentBodySchema = Type.Object({
  name: tournamentNameTypebox,
  // The name of a game of the games list, null for a tournament without a game. Null comes first in the unions:
  // Fastify coerces the body, and a string takes a null as ''.
  gameName: Type.Union([
    Type.Null(),
    Type.String({ maxLength: GAME_NAME_MAX_LENGTH }),
  ]),
  mode: Type.Enum(TournamentMode),
  startsAt: Type.String({ format: 'date-time' }),
  teamSize: teamSizeTypebox,
  // A team with fewer members does not play, it can't be more than the size of a team
  minTeamSize: teamSizeTypebox,
  // Null for as many teams as sign up
  maxTeams: Type.Union([
    Type.Null(),
    Type.Integer({
      minimum: TOURNAMENT_MIN_TEAMS,
      maximum: TOURNAMENT_MAX_TEAMS,
    }),
  ]),
  description: tournamentDescriptionTypebox,
  rules: tournamentRulesTypebox,
  settings: tournamentSettingsTypebox,
})
export const createTournamentPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateTournamentBodySchema = Static<
  typeof createTournamentBodySchema
>
export type CreateTournamentPayloadSchema = Static<
  typeof createTournamentPayloadSchema
>
