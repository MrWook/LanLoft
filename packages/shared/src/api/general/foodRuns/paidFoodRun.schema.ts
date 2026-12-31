import { type Static, Type } from '@fastify/type-provider-typebox'

export const paidFoodRunBodySchema = Type.Object({
  paid: Type.Boolean(),
})

export const paidFoodRunParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
  userId: Type.Integer({ minimum: 1 }),
})

export type PaidFoodRunBody = Static<typeof paidFoodRunBodySchema>
export type PaidFoodRunParams = Static<typeof paidFoodRunParamsSchema>
