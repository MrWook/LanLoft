import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removePlayingParamsSchema = Type.Object({
  etiGameId: Type.String(),
})

export const removePlayingPayloadSchema = emptyResponseTypebox

export const removePlayingMachineParamsSchema = Type.Object({
  hash: Type.String(),
})

export type RemovePlayingParamsSchema = Static<typeof removePlayingParamsSchema>
export type RemovePlayingPayloadSchema = typeof removePlayingPayloadSchema
export type RemovePlayingMachineParamsSchema = Static<
  typeof removePlayingMachineParamsSchema
>
