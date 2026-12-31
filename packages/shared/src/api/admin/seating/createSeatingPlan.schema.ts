import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  SEATING_HALL_MAX_CM,
  SEATING_HALL_MIN_CM,
} from '../../general/seating/seatingTypes'
import { seatingPlanNameTypebox } from './editSeatingPlan.schema'

const hallLengthTypebox = Type.Integer({
  minimum: SEATING_HALL_MIN_CM,
  maximum: SEATING_HALL_MAX_CM,
})

export const createSeatingPlanBodySchema = Type.Object({
  name: seatingPlanNameTypebox,
  widthCm: hallLengthTypebox,
  depthCm: hallLengthTypebox,
})
export type CreateSeatingPlanBodySchema = Static<
  typeof createSeatingPlanBodySchema
>

export const createSeatingPlanPayloadSchema = Type.Object({
  id: Type.Number(),
})
export type CreateSeatingPlanPayloadSchema = Static<
  typeof createSeatingPlanPayloadSchema
>
