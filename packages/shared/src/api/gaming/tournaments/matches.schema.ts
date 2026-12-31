import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  nullableIntegerTypebox,
  tournamentResultInputTypebox,
} from './tournamentFields.schema'
import { TOURNAMENT_MAX_TEAMS, TournamentMatchStatus } from './tournamentTypes'

// The routes take the params of tournamentParams.schema.ts and answer a change with emptyResponseTypebox.

// The result of a match with an entry for each of its teams. A match can hold every team of the tournament (an FFA
// without a match size plays everyone at once), so the list is as long as a tournament can be.
const matchResultTypebox = Type.Array(tournamentResultInputTypebox, {
  minItems: 1,
  maxItems: TOURNAMENT_MAX_TEAMS,
})

export const reportResultBodySchema = Type.Object({
  teams: matchResultTypebox,
})

// The result the user saw of each team of the match, so a confirmation or a dispute never answers a result the
// reporting team changed after the page was loaded
export const answerResultBodySchema = Type.Object({
  loaded: Type.Object({ teams: matchResultTypebox }),
})

// The admin's result, with the status and the result the admin saw, so it never overwrites a result settled meanwhile
export const setResultBodySchema = Type.Object({
  teams: matchResultTypebox,
  loaded: Type.Object({
    status: Type.Enum(TournamentMatchStatus),
    teams: matchResultTypebox,
  }),
})

// The server the match is played on, null for none
export const matchServerBodySchema = Type.Object({
  gameServerId: nullableIntegerTypebox,
})

export type ReportResultBodySchema = Static<typeof reportResultBodySchema>
export type AnswerResultBodySchema = Static<typeof answerResultBodySchema>
export type SetResultBodySchema = Static<typeof setResultBodySchema>
export type MatchServerBodySchema = Static<typeof matchServerBodySchema>
