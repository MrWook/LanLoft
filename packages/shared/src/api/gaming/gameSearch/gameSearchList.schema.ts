import { type Static, Type } from '@fastify/type-provider-typebox'
import { GameSearchStatus } from './gameSearchTypes'

export const gameSearchPlayerTypebox = Type.Object({
  id: Type.Number(),
  displayName: Type.String(),
})
export type GameSearchPlayer = Static<typeof gameSearchPlayerTypebox>

export const gameSearchEntryTypebox = Type.Object({
  id: Type.Number(),
  gameName: Type.String(),
  // the ETI id of the game, which the playing list is keyed by, null for a game of the games list that has none
  gameEtiId: Type.Union([Type.String(), Type.Null()]),
  note: Type.String(),
  maxPlayers: Type.Number(),
  status: Type.Enum(GameSearchStatus),
  creatorUserId: Type.Number(),
  createdAt: Type.String({ format: 'date-time' }),
  statusChangedAt: Type.String({ format: 'date-time' }),
  // in the order they joined, so the creator comes first
  players: Type.Array(gameSearchPlayerTypebox),
})
export type GameSearchEntry = Static<typeof gameSearchEntryTypebox>

// A plain array, so that a client can walk it without knowing the payload
export const listGameSearchPayloadSchema = Type.Array(gameSearchEntryTypebox)
export type ListGameSearchPayloadSchema = Static<
  typeof listGameSearchPayloadSchema
>
