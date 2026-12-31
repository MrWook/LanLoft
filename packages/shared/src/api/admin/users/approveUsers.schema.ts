import { Type, type Static } from '@fastify/type-provider-typebox'

export const approveUsersBodySchema = Type.Object({
  userIds: Type.Array(Type.Integer(), { minItems: 1, maxItems: 200 }),
})

// only the users that were registered and are active now
export const approveUsersPayloadSchema = Type.Object({
  approved: Type.Array(Type.Integer()),
})

export type ApproveUsersBodySchema = Static<typeof approveUsersBodySchema>
export type ApproveUsersPayloadSchema = Static<typeof approveUsersPayloadSchema>
