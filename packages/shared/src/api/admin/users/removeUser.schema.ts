import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeUserParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeUserPayloadSchema = emptyResponseTypebox

export type RemoveUserParamsSchema = Static<typeof removeUserParamsSchema>
export type RemoveUserPayloadSchema = typeof removeUserPayloadSchema
