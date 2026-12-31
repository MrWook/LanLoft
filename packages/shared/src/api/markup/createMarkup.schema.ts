import { Type, type Static } from '@fastify/type-provider-typebox'

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createMarkupBodySchema = Type.Object(
  {
    name: Type.String(),
    language: Type.String(),
    content: Type.String(),
  },
  { additionalProperties: false },
)

export const createMarkupPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateMarkupBodySchema = Static<typeof createMarkupBodySchema>
export type CreateMarkupPayloadSchema = Static<typeof createMarkupPayloadSchema>
