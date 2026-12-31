import { type Static, Type } from '@fastify/type-provider-typebox'

// a game is known to gamedig, eti or both
const gamesEntry = Type.Object({
  name: Type.String(),
  gamedigId: Type.Union([Type.String(), Type.Null()]),
  etiId: Type.Union([Type.String(), Type.Null()]),
})

export type ListGameEntry = Static<typeof gamesEntry>

export const listGamesPayloadSchema = Type.Array(gamesEntry)

export type ListGamesPayloadSchema = Static<typeof listGamesPayloadSchema>
