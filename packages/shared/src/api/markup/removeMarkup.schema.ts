import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'

export const removeMarkupParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeMarkupPayloadSchema = emptyResponseTypebox

export type RemoveMarkupParamsSchema = Static<typeof removeMarkupParamsSchema>
export type RemoveMarkupPayloadSchema = typeof removeMarkupPayloadSchema
