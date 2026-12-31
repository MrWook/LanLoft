import { Type, type Static } from '@fastify/type-provider-typebox'

export const updateContentParamsSchema = Type.Object({
  id: Type.Number(),
})

export const updateContentBodySchema = Type.Object({
  content: Type.String(),
})

export const updateContentPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type UpdateContentParamsSchema = Static<typeof updateContentParamsSchema>
export type UpdateContentBodySchema = Static<typeof updateContentBodySchema>
export type UpdateContentPayloadSchema = Static<
  typeof updateContentPayloadSchema
>
