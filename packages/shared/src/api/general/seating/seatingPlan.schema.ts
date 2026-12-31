import { type Static, Type } from '@fastify/type-provider-typebox'
import { SeatingElementKind, SeatingSide } from './seatingTypes'

export const seatingOccupantTypebox = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  // the name the attendees know each other by, which the plan shows in place of the username when set
  nickname: Type.Union([Type.String(), Type.Null()]),
  clanTag: Type.Union([Type.String(), Type.Null()]),
})
export type SeatingOccupant = Static<typeof seatingOccupantTypebox>

export const seatingSeatTypebox = Type.Object({
  id: Type.Number(),
  side: Type.Enum(SeatingSide),
  position: Type.Number(),
  label: Type.String(),
  occupant: Type.Union([seatingOccupantTypebox, Type.Null()]),
})
export type SeatingSeatEntry = Static<typeof seatingSeatTypebox>

// The footprint in the hall, its top-left corner and its size already rotated
export const seatingElementTypebox = Type.Object({
  id: Type.Number(),
  kind: Type.Enum(SeatingElementKind),
  label: Type.String(),
  x: Type.Number(),
  y: Type.Number(),
  widthCm: Type.Number(),
  depthCm: Type.Number(),
  seats: Type.Array(seatingSeatTypebox),
})
export type SeatingElementEntry = Static<typeof seatingElementTypebox>

export const seatingPlanTypebox = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  widthCm: Type.Number(),
  depthCm: Type.Number(),
  isActive: Type.Boolean(),
  version: Type.Number(),
  elements: Type.Array(seatingElementTypebox),
})
export type SeatingPlanEntry = Static<typeof seatingPlanTypebox>

// The active plan, null without one
export const listSeatingPayloadSchema = Type.Object({
  plan: Type.Union([seatingPlanTypebox, Type.Null()]),
})
export type ListSeatingPayloadSchema = Static<typeof listSeatingPayloadSchema>
