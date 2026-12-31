import { Type, type Static } from '@fastify/type-provider-typebox'

export const restoreBodySchema = Type.Object({
  // optional so the route answers a missing file with its own error code
  backup: Type.Optional(
    Type.Ref('#multipartSharedSchema', {
      isFile: true,
    }),
  ),
})

export const restorePayloadSchema = Type.Object({
  restoredAt: Type.String(),
  version: Type.String(),
})

export type RestorePayloadSchema = Static<typeof restorePayloadSchema>
