import { Type, type Static } from '@fastify/type-provider-typebox'

export const listGameInformationQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const listGameInformationPayloadEntrySchema = Type.Object({
  slug: Type.String(),
  name: Type.String(),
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
