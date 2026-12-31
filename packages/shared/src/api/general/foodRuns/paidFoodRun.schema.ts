import { type Static, Type } from '@fastify/type-provider-typebox'
import { FoodRunPayment } from './foodRunTypes'

// The mark names the payment and the share the host saw: a participant who switched to the balance or ordered more
// meanwhile would otherwise be marked as having paid what they never handed over
export const paidFoodRunBodySchema = Type.Object({
  paid: Type.Boolean(),
  payment: Type.Enum(FoodRunPayment),
  share: Type.Integer({ minimum: 0 }),
})

export const paidFoodRunParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
  userId: Type.Integer({ minimum: 1 }),
})

export type PaidFoodRunBody = Static<typeof paidFoodRunBodySchema>
export type PaidFoodRunParams = Static<typeof paidFoodRunParamsSchema>
