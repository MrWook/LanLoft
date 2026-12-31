import { Type, type Static } from '@fastify/type-provider-typebox'
import { selectGameInformationSchema } from '../../../db/schema/independent/gameInformation'

export const listGameInformationQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const listGameInformationPayloadSchema = Type.Array(
  Type.Pick(selectGameInformationSchema, ['name', 'slug']),
)

export type ListGameInformationQuerystringSchema = Static<
  typeof listGameInformationQuerystringSchema
>
export type ListGameInformationPayloadSchema = Static<
  typeof listGameInformationPayloadSchema
>
