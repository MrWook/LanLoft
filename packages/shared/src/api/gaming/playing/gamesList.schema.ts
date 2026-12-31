import { Type } from '@fastify/type-provider-typebox'

export const gamesListResponseDataType = Type.Object({
  name: Type.String(),
  playerAmount: Type.Number(),
  players: Type.Array(Type.String()),
})

export const gamesListPayloadSchema = Type.Array(gamesListResponseDataType)
