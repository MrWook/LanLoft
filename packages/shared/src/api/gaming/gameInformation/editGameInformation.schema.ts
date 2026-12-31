import { Type, type Static } from '@fastify/type-provider-typebox'

export const editGameInformationParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editGameInformationBodySchema = Type.Object({
  name: Type.String(),
  // the eti id of the game, for its box art, null or left out to unlink it
  etiId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
})

export const editGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type EditGameInformationParamsSchema = Static<
  typeof editGameInformationParamsSchema
>
export type EditGameInformationBodySchema = Static<
  typeof editGameInformationBodySchema
>
export type EditGameInformationPayloadSchema = Static<
  typeof editGameInformationPayloadSchema
>
