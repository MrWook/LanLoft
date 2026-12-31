import { Type, type Static } from '@fastify/type-provider-typebox'

export const listSettingsPayloadSchema = Type.Object({
  settings: Type.Record(Type.String(), Type.String()),
  menu: Type.Array(Type.String()),
})

export type ListSettingsPayloadSchema = Static<typeof listSettingsPayloadSchema>
