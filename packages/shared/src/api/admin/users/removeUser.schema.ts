import { Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeUserParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeUserPayloadSchema = emptyResponseTypebox
