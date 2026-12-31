import { Type } from '@fastify/type-provider-typebox'

export const listSettingsPayloadSchema = Type.Object({
  settings: Type.Record(Type.String(), Type.String()),
  menu: Type.Array(Type.String()),
})
