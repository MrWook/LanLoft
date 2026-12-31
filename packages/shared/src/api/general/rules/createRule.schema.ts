import { Type, type Static } from '@fastify/type-provider-typebox'

export const createRuleBodySchema = Type.Object({
  language: Type.String(),
  text: Type.String(),
})

export const createRulePayloadSchema = Type.Object({ id: Type.Number() })

export type CreateRuleBodySchema = Static<typeof createRuleBodySchema>
export type CreateRulePayloadSchema = Static<typeof createRulePayloadSchema>
