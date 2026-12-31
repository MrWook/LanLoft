import { Type } from '@fastify/type-provider-typebox'
import {
  TOURNAMENT_DESCRIPTION_MAX_LENGTH,
  TOURNAMENT_GUEST_NAME_MAX_LENGTH,
  TOURNAMENT_NAME_MAX_LENGTH,
  TOURNAMENT_RULES_MAX_LENGTH,
  TOURNAMENT_TEAM_NAME_MAX_LENGTH,
} from './tournamentTypes'

// At least one character that is not whitespace
export const tournamentNameTypebox = Type.String({
  minLength: 1,
  maxLength: TOURNAMENT_NAME_MAX_LENGTH,
  pattern: '\\S',
})

export const tournamentTeamNameTypebox = Type.String({
  minLength: 1,
  maxLength: TOURNAMENT_TEAM_NAME_MAX_LENGTH,
  pattern: '\\S',
})

export const tournamentGuestNameTypebox = Type.String({
  minLength: 1,
  maxLength: TOURNAMENT_GUEST_NAME_MAX_LENGTH,
  pattern: '\\S',
})

export const tournamentDescriptionTypebox = Type.String({
  maxLength: TOURNAMENT_DESCRIPTION_MAX_LENGTH,
})

export const tournamentRulesTypebox = Type.String({
  maxLength: TOURNAMENT_RULES_MAX_LENGTH,
})

// An integer or null. Fastify coerces the body, and a union of the two would turn one of them into the other, whatever
// the order: Union([Integer, Null]) takes a null as 0, Union([Null, Integer]) takes a 0 (and false and '') as null.
// A schema with both types keeps a value that already is one of them as it is.
export const nullableIntegerTypebox = Type.Unsafe<number | null>({
  type: ['integer', 'null'],
})

// What a team reports for a match, the fields its result kind does not use are null
export const tournamentResultInputTypebox = Type.Object({
  teamId: Type.Number(),
  score: nullableIntegerTypebox,
  rank: nullableIntegerTypebox,
})
