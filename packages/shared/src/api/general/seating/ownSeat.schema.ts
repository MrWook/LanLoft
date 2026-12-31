import { type Static, Type } from '@fastify/type-provider-typebox'
import { nullableIntegerTypebox } from '../../gaming/tournaments/tournamentFields.schema'

// A seat of the active plan to sit on, null to leave the own seat
export const ownSeatBodySchema = Type.Object({
  seatId: nullableIntegerTypebox,
})
export type OwnSeatBodySchema = Static<typeof ownSeatBodySchema>
