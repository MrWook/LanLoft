import { Type, type Static } from '@fastify/type-provider-typebox'

// The most sign-ups one request approves. The users page sends a longer selection in batches of this size.
export const APPROVE_USERS_MAX = 200

export const approveUsersBodySchema = Type.Object({
  userIds: Type.Array(Type.Integer(), {
    minItems: 1,
    maxItems: APPROVE_USERS_MAX,
    uniqueItems: true,
  }),
})

// Only the users that were registered and are active now.
export const approveUsersPayloadSchema = Type.Object({
  approved: Type.Array(Type.Integer()),
})

export type ApproveUsersBodySchema = Static<typeof approveUsersBodySchema>
export type ApproveUsersPayloadSchema = Static<typeof approveUsersPayloadSchema>
