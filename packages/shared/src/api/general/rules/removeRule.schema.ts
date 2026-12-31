import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeRuleParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeRulePayloadSchema = emptyResponseTypebox

export type RemoveRuleParamsSchema = Static<typeof removeRuleParamsSchema>
export type RemoveRulePayloadSchema = typeof removeRulePayloadSchema
