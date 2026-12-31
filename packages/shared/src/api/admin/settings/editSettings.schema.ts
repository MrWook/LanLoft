import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const editSettingsBodySchema = Type.Object({
  settings: Type.Record(Type.String(), Type.String()),
  menu: Type.Array(Type.Number()),
})

export const editSettingsPayloadSchema = emptyResponseTypebox

export type EditSettingsBodySchema = Static<typeof editSettingsBodySchema>
export type EditSettingsPayloadSchema = typeof editSettingsPayloadSchema
