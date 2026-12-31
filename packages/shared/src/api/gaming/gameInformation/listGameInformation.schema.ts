import { Type, type Static } from '@fastify/type-provider-typebox'
import { selectGameInformationSchema } from '../../../db/schema/independent/gameInformation'

export const listGameInformationQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const listGameInformationPayloadEntrySchema = Type.Pick(
  selectGameInformationSchema,
  ['name', 'slug'],
)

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
