import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { UserStatus } from '../../typeList.schema'
import { passwordTypebox } from './createUser.schema'

export const editUserParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editUserBodySchema = Type.Object({
  username: Type.String({ minLength: 1, maxLength: 191 }),
  // empty keeps the password
  password: Type.Union([Type.Literal(''), passwordTypebox]),
  status: Type.Enum(UserStatus),
  permissionGroupId: Type.Number(),
  mustChangePassword: Type.Boolean(),
})

export const editUserPayloadSchema = emptyResponseTypebox

export type EditUserParamsSchema = Static<typeof editUserParamsSchema>
export type EditUserBodySchema = Static<typeof editUserBodySchema>
export type EditUserPayloadSchema = typeof editUserPayloadSchema
