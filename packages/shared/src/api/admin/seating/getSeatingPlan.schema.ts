import { type Static } from '@fastify/type-provider-typebox'
import { seatingPlanTypebox } from '../../general/seating/seatingPlan.schema'

// The plan with its occupants, for the editor
export const getSeatingPlanPayloadSchema = seatingPlanTypebox
export type GetSeatingPlanPayloadSchema = Static<
  typeof getSeatingPlanPayloadSchema
>
