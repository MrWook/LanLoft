import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'

export const removeFileParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeFilePayloadSchema = emptyResponseTypebox

export type RemoveFileParamsSchema = Static<typeof removeFileParamsSchema>
export type RemoveFilePayloadSchema = typeof removeFilePayloadSchema
