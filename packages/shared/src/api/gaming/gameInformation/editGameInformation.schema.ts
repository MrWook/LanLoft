import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertGameInformationSchema } from '../../../db/schema/independent/gameInformation'

export const editGameInformationParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editGameInformationBodySchema = Type.Pick(
  insertGameInformationSchema,
  ['name'],
)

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
