import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const endTakeoverParamsSchema = Type.Object({
  id: Type.Number(),
})
export type EndTakeoverParamsSchema = Static<typeof endTakeoverParamsSchema>

export const endTakeoverPayloadSchema = emptyResponseTypebox
export type EndTakeoverPayloadSchema = typeof endTakeoverPayloadSchema
