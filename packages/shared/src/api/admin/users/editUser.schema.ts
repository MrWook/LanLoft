import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { UserStatus } from '../../typeList.schema'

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

export type EditUserParamsSchema = Static<typeof editUserParamsSchema>
export type EditUserBodySchema = Static<typeof editUserBodySchema>
export type EditUserPayloadSchema = typeof editUserPayloadSchema
