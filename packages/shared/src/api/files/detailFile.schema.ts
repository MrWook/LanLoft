import { Type, type Static } from '@fastify/type-provider-typebox'

export const detailFileParamsSchema = Type.Object({
  name: Type.String(),
})

// The route streams the stored file itself, so Swagger shows a binary body and nothing serializes it
export const detailFilePayloadSchema = Type.String({ format: 'binary' })

export type DetailFileParamsSchema = Static<typeof detailFileParamsSchema>
