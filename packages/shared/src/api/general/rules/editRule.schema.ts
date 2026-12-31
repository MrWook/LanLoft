import { Type, type Static } from '@fastify/type-provider-typebox'

export const editRuleParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editRuleBodySchema = Type.Object({
  type: Type.String(),
  text: Type.String(),
  language: Type.String(),
})

export const editRulePayloadSchema = Type.Object({ id: Type.Number() })

export type EditRuleParamsSchema = Static<typeof editRuleParamsSchema>
export type EditRuleBodySchema = Static<typeof editRuleBodySchema>
export type EditRulePayloadSchema = Static<typeof editRulePayloadSchema>
