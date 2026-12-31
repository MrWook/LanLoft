import { type Static, Type } from '@fastify/type-provider-typebox'

export const seatingPlanSummaryTypebox = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  widthCm: Type.Number(),
  depthCm: Type.Number(),
  isActive: Type.Boolean(),
  seatCount: Type.Number(),
  occupiedCount: Type.Number(),
})
export type SeatingPlanSummaryEntry = Static<typeof seatingPlanSummaryTypebox>

export const listSeatingPlansPayloadSchema = Type.Array(
  seatingPlanSummaryTypebox,
)
export type ListSeatingPlansPayloadSchema = Static<
  typeof listSeatingPlansPayloadSchema
>
