import { Type, type Static } from '@fastify/type-provider-typebox'

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createRuleBodySchema = Type.Object(
  {
    language: Type.String(),
    text: Type.String(),
  },
  { additionalProperties: false },
)

export const createRulePayloadSchema = Type.Object({ id: Type.Number() })

export type CreateRuleBodySchema = Static<typeof createRuleBodySchema>
export type CreateRulePayloadSchema = Static<typeof createRulePayloadSchema>
