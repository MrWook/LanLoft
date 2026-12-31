import { Type, type Static } from '@fastify/type-provider-typebox'

// the hash identifies the machine, so one of them can be taken off the list
export const gamesListPlayerType = Type.Object({
  name: Type.String(),
  hash: Type.String(),
})

export const gamesListResponseDataType = Type.Object({
  gameName: Type.String(),
  // null for games that are only known to eti
  gamedigId: Type.Union([Type.String(), Type.Null()]),
  etiGameId: Type.String(),
  playerAmount: Type.Number(),
  players: Type.Array(gamesListPlayerType),
})

export const gamesListPayloadSchema = Type.Array(gamesListResponseDataType)

export type GamesListPlayer = Static<typeof gamesListPlayerType>
export type GamesListPayloadEntry = Static<typeof gamesListResponseDataType>
export type GamesListPayloadSchema = Static<typeof gamesListPayloadSchema>
