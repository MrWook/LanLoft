import { type Static, Type } from '@fastify/type-provider-typebox'

export const permissionsTypebox = Type.Array(
  Type.Object({
    name: Type.String(),
    method: Type.String(),
    isPermissionNeeded: Type.Boolean(),
    url: Type.String(),
  }),
)

export const loginBodySchema = Type.Object({
  username: Type.String(),
  password: Type.String(),
})

export const loginPayloadSchema = Type.Object({
  permissions: permissionsTypebox,
  exp: Type.String({ format: 'date-time' }),
  username: Type.String(),
  userId: Type.Number(),
  // the user may use nothing but the password change until they chose a new password
  mustChangePassword: Type.Boolean(),
  // a super user may hand out the flag in the user dialog
  isSuper: Type.Boolean(),
})

export type LoginBodySchema = Static<typeof loginBodySchema>

export type LoginPayloadSchema = Static<typeof loginPayloadSchema>

export type PermissionsTypebox = Static<typeof permissionsTypebox>
