import { Type, type Static } from '@fastify/type-provider-typebox'
import { selectGameInformationSchema } from '../../../db/schema/independent/gameInformation'

export const detailsGameInformationParamsSchema = Type.Object({
  slug: Type.String(),
  language: Type.String(),
})

export const detailsGameInformationPayloadSchema = selectGameInformationSchema

export type DetailsGameInformationParamsSchema = Static<
  typeof detailsGameInformationParamsSchema
>
export type DetailsGameInformationPayloadSchema = Static<
  typeof detailsGameInformationPayloadSchema
>
