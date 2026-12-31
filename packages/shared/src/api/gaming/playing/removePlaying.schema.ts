import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removePlayingParamsSchema = Type.Object({
  etiGameId: Type.String(),
})

export const removePlayingPayloadSchema = emptyResponseTypebox

export type RemovePlayingParamsSchema = Static<typeof removePlayingParamsSchema>
export type RemovePlayingPayloadSchema = typeof removePlayingPayloadSchema
