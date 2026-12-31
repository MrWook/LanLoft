import { Type, type Static } from '@fastify/type-provider-typebox'

export const createGameInformationBodySchema = Type.Object({
  name: Type.String(),
  language: Type.String(),
  // the eti id of the game, for its box art
  etiId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
})

export const createGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type CreateGameInformationBodySchema = Static<
  typeof createGameInformationBodySchema
>
export type CreateGameInformationPayloadSchema = Static<
  typeof createGameInformationPayloadSchema
>
