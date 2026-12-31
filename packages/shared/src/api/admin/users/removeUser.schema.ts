import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeUserParamsSchema = Type.Object({
  id: Type.Number(),
})

// Rejecting a sign-up removes the user only while they still wait for an approval, so a sign-up another admin approved
// meanwhile is not deleted with everything the attendee did since
export const removeUserQuerySchema = Type.Object({
  pendingOnly: Type.Optional(Type.Boolean()),
})

export const removeUserPayloadSchema = emptyResponseTypebox

export type RemoveUserParamsSchema = Static<typeof removeUserParamsSchema>
export type RemoveUserQuerySchema = Static<typeof removeUserQuerySchema>
export type RemoveUserPayloadSchema = typeof removeUserPayloadSchema
