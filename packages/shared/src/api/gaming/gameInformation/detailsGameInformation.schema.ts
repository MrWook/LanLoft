import { Type, type Static } from '@fastify/type-provider-typebox'

export const detailsGameInformationParamsSchema = Type.Object({
  slug: Type.String(),
  language: Type.String(),
})

export const detailsGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  slug: Type.String(),
  content: Type.String(),
  language: Type.String(),
  etiId: Type.Union([Type.String(), Type.Null()]),
  version: Type.Number(),
})

export type DetailsGameInformationParamsSchema = Static<
  typeof detailsGameInformationParamsSchema
>
export type DetailsGameInformationPayloadSchema = Static<
  typeof detailsGameInformationPayloadSchema
>
