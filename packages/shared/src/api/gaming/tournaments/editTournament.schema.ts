import { type Static, Type } from '@fastify/type-provider-typebox'
import { createTournamentBodySchema } from './createTournament.schema'
import { tournamentParamsSchema } from './tournamentParams.schema'

export const editTournamentParamsSchema = tournamentParamsSchema
export const editTournamentBodySchema = createTournamentBodySchema
export const editTournamentPayloadSchema = Type.Object({ id: Type.Number() })

export type EditTournamentParamsSchema = Static<
  typeof editTournamentParamsSchema
>
export type EditTournamentBodySchema = Static<typeof editTournamentBodySchema>
export type EditTournamentPayloadSchema = Static<
  typeof editTournamentPayloadSchema
>
