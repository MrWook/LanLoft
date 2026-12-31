import { Type, type Static } from '@fastify/type-provider-typebox'

export const updateContentParamsSchema = Type.Object({
  id: Type.Number(),
})

export const updateContentBodySchema = Type.Object({
  content: Type.String(),
  // the version of the content the editor loaded, the save is refused when it changed since
  version: Type.Integer({ minimum: 0 }),
})

// the version after the save, which the next save of the same editor sends
export const updateContentPayloadSchema = Type.Object({
  id: Type.Number(),
  version: Type.Number(),
})

export type UpdateContentParamsSchema = Static<typeof updateContentParamsSchema>
export type UpdateContentBodySchema = Static<typeof updateContentBodySchema>
export type UpdateContentPayloadSchema = Static<
  typeof updateContentPayloadSchema
>
