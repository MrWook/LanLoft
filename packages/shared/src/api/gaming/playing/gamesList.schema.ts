import { Type, type Static } from '@fastify/type-provider-typebox'
import { nullableIntegerTypebox } from '../tournaments/tournamentFields.schema'

// The id identifies the player, so one of them can be taken off the list. The name is the linked user's, else the
// in-game one, and userId is the linked user, null for a player without a link or one linked to a user who is not
// active. isLinked is true for any link, so staff are still offered to clear one whose user is not active.
export const gamesListPlayerType = Type.Object({
  name: Type.String(),
  id: Type.Integer(),
  userId: nullableIntegerTypebox,
  isLinked: Type.Boolean(),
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
