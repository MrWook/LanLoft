import { Type, type Static } from '@fastify/type-provider-typebox'

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createGameInformationBodySchema = Type.Object(
  {
    name: Type.String(),
    language: Type.String(),
    // the eti id of the game, for its box art
    etiId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  },
  { additionalProperties: false },
)

export const createGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type CreateGameInformationBodySchema = Static<
  typeof createGameInformationBodySchema
>
export type CreateGameInformationPayloadSchema = Static<
  typeof createGameInformationPayloadSchema
>
