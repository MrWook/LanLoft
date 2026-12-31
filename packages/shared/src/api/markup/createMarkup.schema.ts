import { Type, type Static } from '@fastify/type-provider-typebox'

export const createMarkupBodySchema = Type.Object({
  name: Type.String(),
  language: Type.String(),
  content: Type.String(),
})

export const createMarkupPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateMarkupBodySchema = Static<typeof createMarkupBodySchema>
export type CreateMarkupPayloadSchema = Static<typeof createMarkupPayloadSchema>
