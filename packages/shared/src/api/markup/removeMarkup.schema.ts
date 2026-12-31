import { Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'

export const removeMarkupParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeMarkupPayloadSchema = emptyResponseTypebox
