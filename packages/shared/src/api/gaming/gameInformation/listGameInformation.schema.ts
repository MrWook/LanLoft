import { Type, type Static } from '@fastify/type-provider-typebox'

export const listGameInformationQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const listGameInformationPayloadEntrySchema = Type.Object({
  slug: Type.String(),
  name: Type.String(),
  // the eti id of the game, for its box art, null when the entry is not linked to a game
  etiId: Type.Union([Type.String(), Type.Null()]),
})

export const listGameInformationPayloadSchema = Type.Array(
  listGameInformationPayloadEntrySchema,
)

export type ListGameInformationQuerystringSchema = Static<
  typeof listGameInformationQuerystringSchema
>
export type ListGameInformationPayloadEntrySchema = Static<
  typeof listGameInformationPayloadEntrySchema
>

export type ListGameInformationPayloadSchema = Static<
  typeof listGameInformationPayloadSchema
>
