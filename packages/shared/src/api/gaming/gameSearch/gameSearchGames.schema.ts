import { type Static, Type } from '@fastify/type-provider-typebox'

// The games of the games list, which the post dialog offers; a search's game must be one of them
export const gameSearchGamesPayloadSchema = Type.Array(
  Type.Object({
    name: Type.String(),
    etiId: Type.Union([Type.String(), Type.Null()]),
  }),
)
export type GameSearchGamesPayloadSchema = Static<
  typeof gameSearchGamesPayloadSchema
>
