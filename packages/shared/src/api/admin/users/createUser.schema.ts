import { Type } from '@fastify/type-provider-typebox'
import { insertUsersSchema, UserStatus } from '../../../db/schema/users'

export const createUserBodySchema = Type.Object({
  username: Type.String(),
  password: Type.String({ maxLength: 72 }),
  status: Type.Enum(UserStatus),
  permissionGroupId: Type.Number(),
})

export const createUserPayloadSchema = insertUsersSchema
