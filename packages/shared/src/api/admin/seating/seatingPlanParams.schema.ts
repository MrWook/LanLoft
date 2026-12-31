import { type Static, Type } from '@fastify/type-provider-typebox'

export const seatingPlanParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})
export type SeatingPlanParamsSchema = Static<typeof seatingPlanParamsSchema>
