import { type Static, Type } from '@fastify/type-provider-typebox'

// The password the orga on duty sets for the asker of a forgotten-password request
export const resetPasswordPayloadSchema = Type.Object({
  password: Type.String(),
})
export type ResetPasswordPayload = Static<typeof resetPasswordPayloadSchema>
