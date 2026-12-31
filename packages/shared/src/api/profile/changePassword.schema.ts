import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'
import { passwordTypebox } from '../admin/users/createUser.schema'

export const changePasswordBodySchema = Type.Object({
  // only checked against the stored hash, so no length rules of its own
  currentPassword: Type.String({ maxLength: 72 }),
  newPassword: passwordTypebox,
})

export const changePasswordPayloadSchema = emptyResponseTypebox

export type ChangePasswordBodySchema = Static<typeof changePasswordBodySchema>
export type ChangePasswordPayloadSchema = typeof changePasswordPayloadSchema
