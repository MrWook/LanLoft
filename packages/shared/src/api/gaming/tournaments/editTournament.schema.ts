import { type Static, Type } from '@fastify/type-provider-typebox'
import { createTournamentBodySchema } from './createTournament.schema'
import { tournamentParamsSchema } from './tournamentParams.schema'

export const editTournamentParamsSchema = tournamentParamsSchema
export const editTournamentBodySchema = Type.Object({
  ...createTournamentBodySchema.properties,
  // what the form was filled with, the settings as the details show them: the server refuses the edit once another one
  // changed the tournament meanwhile, so a save never undoes it unseen
  loaded: createTournamentBodySchema,
})
export const editTournamentPayloadSchema = Type.Object({ id: Type.Number() })

export type EditTournamentParamsSchema = Static<
  typeof editTournamentParamsSchema
>
export type EditTournamentBodySchema = Static<typeof editTournamentBodySchema>
export type EditTournamentPayloadSchema = Static<
  typeof editTournamentPayloadSchema
>
