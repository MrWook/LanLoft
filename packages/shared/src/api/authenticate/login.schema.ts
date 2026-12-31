import { type Static, Type } from '@fastify/type-provider-typebox'

// The names of the routes that need a permission and that the user holds. The frontend only shows or hides by them,
// the backend checks every request on its own, so public routes are left out to keep the page's payload small.
export const permissionsTypebox = Type.Array(Type.String())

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
