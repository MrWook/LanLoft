import { Type } from '@fastify/type-provider-typebox'

export const createRuleBodySchema = Type.Object({
  language: Type.String(),
  text: Type.String(),
})

export const createRulePayloadSchema = Type.Object({ id: Type.Number() })
