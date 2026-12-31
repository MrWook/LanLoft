import { type Static, Type } from '@fastify/type-provider-typebox'
import { GAME_NAME_MAX_LENGTH } from '../../admin/games/listGames.schema'
import { createTournamentBodySchema } from './createTournament.schema'
import { tournamentParamsSchema } from './tournamentParams.schema'
import { tournamentSettingsTypebox } from './tournamentSettings'
import { nullableIntegerTypebox } from './tournamentFields.schema'
import { TournamentMode } from './tournamentTypes'

// A week either side of the party's start at most
export const TOURNAMENT_TEMPLATE_MAX_OFFSET_MINUTES = 7 * 24 * 60

// What a template stores of a tournament: the fields of the create body, a start that is a number of minutes after the
// party's start (null without one) instead of a date.
const templateFieldsSchema = Type.Omit(createTournamentBodySchema, ['startsAt'])

export const tournamentTemplateBodySchema = Type.Object({
  ...templateFieldsSchema.properties,
  // Null when the template has no start. Fastify coerces the body, so a type list keeps a 0 a 0.
  startOffsetMinutes: Type.Unsafe<number | null>({
    type: ['integer', 'null'],
    minimum: -TOURNAMENT_TEMPLATE_MAX_OFFSET_MINUTES,
    maximum: TOURNAMENT_TEMPLATE_MAX_OFFSET_MINUTES,
  }),
})

export const tournamentTemplateSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  gameName: Type.Union([
    Type.String({ maxLength: GAME_NAME_MAX_LENGTH }),
    Type.Null(),
  ]),
  mode: Type.Enum(TournamentMode),
  teamSize: Type.Number(),
  minTeamSize: Type.Number(),
  maxTeams: nullableIntegerTypebox,
  description: Type.String(),
  rules: Type.String(),
  settings: tournamentSettingsTypebox,
  startOffsetMinutes: nullableIntegerTypebox,
})

export const tournamentTemplateParamsSchema = tournamentParamsSchema
export const listTournamentTemplatesPayloadSchema = Type.Array(
  tournamentTemplateSchema,
)
export const tournamentTemplateIdPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type TournamentTemplate = Static<typeof tournamentTemplateSchema>
export type TournamentTemplateBodySchema = Static<
  typeof tournamentTemplateBodySchema
>
