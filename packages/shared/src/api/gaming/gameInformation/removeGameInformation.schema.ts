import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeGameInformationParamsSchema = Type.Object({
  slug: Type.String(),
})

export const removeGameInformationPayloadSchema = emptyResponseTypebox

export const removeGameInformationResponseSchema = {
  200: emptyResponseTypebox,
}

export type RemoveGameInformationParamsSchema = Static<
  typeof removeGameInformationParamsSchema
>
export type RemoveGameInformationPayloadSchema =
  typeof removeGameInformationPayloadSchema
export type RemoveGameInformationResponseSchema =
  typeof removeGameInformationResponseSchema
