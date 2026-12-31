import { Type } from '@fastify/type-provider-typebox'
import { UserStatus } from '../../../db/schema/users'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const editUserParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editUserBodySchema = Type.Object({
  username: Type.String(),
  password: Type.String({ maxLength: 72 }),
  status: Type.Enum(UserStatus),
  permissionGroupId: Type.Number(),
})

export const editUserPayloadSchema = emptyResponseTypebox
