import { type Static, Type } from '@fastify/type-provider-typebox'
import { FoodRunStatus } from './foodRunTypes'

export const statusFoodRunBodySchema = Type.Object({
  status: Type.Enum(FoodRunStatus),
})

export type StatusFoodRunBody = Static<typeof statusFoodRunBodySchema>

// What a cancel leaves to be settled by hand, empty for the other changes: the cash shares marked paid, which the host
// hands back as the cancel books nothing for them, and what the host has to top up when taking their credit back left
// their balance below 0 (0 otherwise)
export const statusFoodRunPayloadSchema = Type.Object({
  cashToHandBack: Type.Array(
    Type.Object({
      userId: Type.Integer(),
      displayName: Type.String(),
      amount: Type.Integer(),
    }),
  ),
  hostTopUp: Type.Integer({ minimum: 0 }),
})

export type StatusFoodRunPayload = Static<typeof statusFoodRunPayloadSchema>
