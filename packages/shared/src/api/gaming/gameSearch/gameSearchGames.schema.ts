import { type Static, Type } from '@fastify/type-provider-typebox'

// The games a search can name: the ones of the games list, a search may also name a game that is not on it
export const gameSearchGamesPayloadSchema = Type.Array(
  Type.Object({
    name: Type.String(),
    etiId: Type.Union([Type.String(), Type.Null()]),
  }),
)
export type GameSearchGamesPayloadSchema = Static<
  typeof gameSearchGamesPayloadSchema
>
