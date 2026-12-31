import { Type, type Static } from '@fastify/type-provider-typebox'

export const editMarkupParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editMarkupBodySchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  language: Type.String(),
  content: Type.String(),
})

export const editMarkupPayloadSchema = Type.Object({ id: Type.Number() })

export type EditMarkupParamsSchema = Static<typeof editMarkupParamsSchema>
export type EditMarkupBodySchema = Static<typeof editMarkupBodySchema>
export type EditMarkupPayloadSchema = Static<typeof editMarkupPayloadSchema>
