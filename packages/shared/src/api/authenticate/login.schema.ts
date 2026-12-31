import { Type } from '@fastify/type-provider-typebox'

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

export const login200ResponseSchema = Type.Object({
  permissions: permissionsTypebox,
  exp: Type.String({ format: 'date-time' }),
  username: Type.String(),
  userId: Type.Number(),
})
