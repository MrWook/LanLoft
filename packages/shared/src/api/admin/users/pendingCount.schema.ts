import { Type, type Static } from '@fastify/type-provider-typebox'

export const pendingCountPayloadSchema = Type.Object({
  count: Type.Integer(),
})

export type PendingCountPayloadSchema = Static<typeof pendingCountPayloadSchema>
