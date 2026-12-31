import { type Static, Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { tournamentParamsSchema } from './tournamentParams.schema'
import { TournamentStatus } from './tournamentTypes'

// The statuses an admin sets by hand, a tournament runs and ends through start, reset and its results
export const tournamentStatusParamsSchema = tournamentParamsSchema
export const tournamentStatusBodySchema = Type.Object({
  status: Type.Union([
    Type.Literal(TournamentStatus.DRAFT),
    Type.Literal(TournamentStatus.REGISTRATION),
    Type.Literal(TournamentStatus.CHECK_IN),
  ]),
})
export const tournamentStatusPayloadSchema = emptyResponseTypebox

export type TournamentStatusParamsSchema = Static<
  typeof tournamentStatusParamsSchema
>
export type TournamentStatusBodySchema = Static<
  typeof tournamentStatusBodySchema
>
export type TournamentStatusPayloadSchema = typeof tournamentStatusPayloadSchema
