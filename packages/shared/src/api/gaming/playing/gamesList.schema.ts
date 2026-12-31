import { Type, type Static } from '@fastify/type-provider-typebox'

export const gamesListResponseDataType = Type.Object({
  gameName: Type.String(),
  gamedigId: Type.String(),
  playerAmount: Type.Number(),
  players: Type.Array(Type.String()),
})

export const gamesListPayloadSchema = Type.Array(gamesListResponseDataType)

export type GamesListResponseDataType = Static<typeof gamesListResponseDataType>
export type GamesListPayloadSchema = Static<typeof gamesListPayloadSchema>
