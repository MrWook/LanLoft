import { Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeRuleParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeRulePayloadSchema = emptyResponseTypebox
