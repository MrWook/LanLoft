import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  nullableIntegerTypebox,
  tournamentResultInputTypebox,
} from './tournamentFields.schema'
import { TOURNAMENT_MAX_TEAMS } from './tournamentTypes'

// The routes take the params of tournamentParams.schema.ts and answer a change with emptyResponseTypebox.

// The result of a match with an entry for each of its teams. A match can hold every team of the tournament (an FFA
// without a match size plays everyone at once), so the list is as long as a tournament can be.
export const reportResultBodySchema = Type.Object({
  teams: Type.Array(tournamentResultInputTypebox, {
    minItems: 1,
    maxItems: TOURNAMENT_MAX_TEAMS,
  }),
})

// The server the match is played on, null for none
export const matchServerBodySchema = Type.Object({
  gameServerId: nullableIntegerTypebox,
})

export type ReportResultBodySchema = Static<typeof reportResultBodySchema>
export type MatchServerBodySchema = Static<typeof matchServerBodySchema>
