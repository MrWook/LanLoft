import { type Static, Type } from '@fastify/type-provider-typebox'
import { nullableIntegerTypebox } from '../../gaming/tournaments/tournamentFields.schema'

export const assignSeatParamsSchema = Type.Object({
  seatId: Type.Integer({ minimum: 1 }),
})
export type AssignSeatParamsSchema = Static<typeof assignSeatParamsSchema>

// The user to sit on the seat, null to clear it. A clear names the occupant the desk saw, since its view may be stale
// and someone else may sit there by now.
export const assignSeatBodySchema = Type.Object({
  userId: nullableIntegerTypebox,
  occupantUserId: Type.Optional(Type.Integer({ minimum: 1 })),
})
export type AssignSeatBodySchema = Static<typeof assignSeatBodySchema>
