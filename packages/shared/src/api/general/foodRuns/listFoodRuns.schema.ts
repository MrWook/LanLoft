import { type Static, Type } from '@fastify/type-provider-typebox'
import { FoodRunStatus } from './foodRunTypes'

export const listFoodRunsEntryTypebox = Type.Object({
  id: Type.Integer(),
  title: Type.String(),
  status: Type.Enum(FoodRunStatus),
  deadline: Type.String({ format: 'date-time' }),
  hostDisplayName: Type.Union([Type.String(), Type.Null()]),
  participantCount: Type.Integer(),
  total: Type.Integer(),
  ownShare: Type.Integer(),
})

export const listFoodRunsPayloadSchema = Type.Array(listFoodRunsEntryTypebox)

export type ListFoodRunsEntry = Static<typeof listFoodRunsEntryTypebox>
export type ListFoodRunsPayload = Static<typeof listFoodRunsPayloadSchema>
