import { Type, type Static } from '@fastify/type-provider-typebox'
import { UserStatus } from '../../typeList.schema'

export const createUserBodySchema = Type.Object({
  username: Type.String(),
  password: Type.String({ maxLength: 72 }),
  status: Type.Enum(UserStatus),
  permissionGroupId: Type.Number(),
})

export const createUserPayloadSchema = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  password: Type.String(),
  status: Type.String(),
  isSuper: Type.String(),
  permissionGroupId: Type.Number(),
})

export type CreateUserBodySchema = Static<typeof createUserBodySchema>
export type CreateUserPayloadSchema = Static<typeof createUserPayloadSchema>
