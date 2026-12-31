import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertUsersSchema } from '../../../db/schema/users'
import { UserStatus } from '../../typeList.schema'

export const createUserBodySchema = Type.Object({
  username: Type.String(),
  password: Type.String({ maxLength: 72 }),
  status: Type.Enum(UserStatus),
  permissionGroupId: Type.Number(),
})

export const createUserPayloadSchema = insertUsersSchema

export type CreateUserBodySchema = Static<typeof createUserBodySchema>
export type CreateUserPayloadSchema = Static<typeof createUserPayloadSchema>
