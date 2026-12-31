import { type Static, Type } from '@fastify/type-provider-typebox'
import { FoodRunStatus } from './foodRunTypes'

export const statusFoodRunBodySchema = Type.Object({
  status: Type.Enum(FoodRunStatus),
})

export type StatusFoodRunBody = Static<typeof statusFoodRunBodySchema>
