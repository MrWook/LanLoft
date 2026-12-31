import { type Static, Type } from '@fastify/type-provider-typebox'

const gamesEntry = Type.Object({
  name: Type.String(),
  gamedigId: Type.String(),
  etiId: Type.String(),
})

export type ListGameEntry = Static<typeof gamesEntry>

export const listGamesPayloadSchema = Type.Array(gamesEntry)

export type ListGamesPayloadSchema = Static<typeof listGamesPayloadSchema>
