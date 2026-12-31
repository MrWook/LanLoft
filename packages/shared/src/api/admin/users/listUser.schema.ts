import { type Static, Type } from '@fastify/type-provider-typebox'
import { UserStatus } from '../../typeList.schema'

export const listUserEntry = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  nickname: Type.Union([Type.String(), Type.Null()]),
  status: Type.Enum(UserStatus),
  isSuper: Type.Boolean(),
  permissionGroupId: Type.Number(),
  mustChangePassword: Type.Boolean(),
  paidAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  checkedInAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
})

export const listUserPayloadSchema = Type.Array(listUserEntry)

export type ListUserEntry = Static<typeof listUserEntry>
export type ListUserPayloadSchema = Static<typeof listUserPayloadSchema>
