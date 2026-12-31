import { type Static, Type } from '@fastify/type-provider-typebox'

export const listUserEntry = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  status: Type.String(),
  isSuper: Type.String(),
  permissionGroupId: Type.Number(),
})

export const listUserPayloadSchema = Type.Array(listUserEntry)

export type ListUserEntry = Static<typeof listUserEntry>
export type ListUserPayloadSchema = Static<typeof listUserPayloadSchema>
