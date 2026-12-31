import { type Static, Type } from '@fastify/type-provider-typebox'
import { FoodRunPayment, FoodRunStatus } from './foodRunTypes'

export const listFoodRunsEntryTypebox = Type.Object({
  id: Type.Integer(),
  title: Type.String(),
  status: Type.Enum(FoodRunStatus),
  deadline: Type.String({ format: 'date-time' }),
  hostDisplayName: Type.Union([Type.String(), Type.Null()]),
  participantCount: Type.Integer(),
  total: Type.Integer(),
  ownShare: Type.Integer(),
  // Whether the viewer hosts the run, whose own share settles itself
  isHost: Type.Boolean(),
  // How the viewer pays their share and whether it is settled, as on the run's page; null when they did not join
  ownPayment: Type.Union([
    Type.Object({
      payment: Type.Enum(FoodRunPayment),
      chargedAmount: Type.Integer(),
      paidAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    }),
    Type.Null(),
  ]),
})

export const listFoodRunsPayloadSchema = Type.Array(listFoodRunsEntryTypebox)

export type ListFoodRunsEntry = Static<typeof listFoodRunsEntryTypebox>
export type ListFoodRunsPayload = Static<typeof listFoodRunsPayloadSchema>
