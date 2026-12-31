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
})

export type LoginBodySchema = Static<typeof loginBodySchema>

export type LoginPayloadSchema = Static<typeof loginPayloadSchema>

export type PermissionsTypebox = Static<typeof permissionsTypebox>
