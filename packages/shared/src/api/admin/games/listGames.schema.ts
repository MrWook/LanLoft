import { type Static, Type } from '@fastify/type-provider-typebox'

// The length of the varchar(191) column games.name, which a game search and a tournament reference
export const GAME_NAME_MAX_LENGTH = 191

// a game is known to gamedig, eti or both
const gamesEntry = Type.Object({
  name: Type.String(),
  gamedigId: Type.Union([Type.String(), Type.Null()]),
  etiId: Type.Union([Type.String(), Type.Null()]),
})

export type ListGameEntry = Static<typeof gamesEntry>

export const listGamesPayloadSchema = Type.Array(gamesEntry)

export type ListGamesPayloadSchema = Static<typeof listGamesPayloadSchema>
