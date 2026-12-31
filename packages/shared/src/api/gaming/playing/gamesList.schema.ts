import { Type, type Static } from '@fastify/type-provider-typebox'

export const gamesListResponseDataType = Type.Object({
  gameName: Type.String(),
  // null for games that are only known to eti
  gamedigId: Type.Union([Type.String(), Type.Null()]),
  etiGameId: Type.String(),
  playerAmount: Type.Number(),
  players: Type.Array(Type.String()),
})

export const gamesListPayloadSchema = Type.Array(gamesListResponseDataType)

export type GamesListPayloadEntry = Static<typeof gamesListResponseDataType>
export type GamesListPayloadSchema = Static<typeof gamesListPayloadSchema>
