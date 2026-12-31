import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeGameServerParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeGameServerPayloadSchema = emptyResponseTypebox

export type RemoveGameServerParamsSchema = Static<
  typeof removeGameServerParamsSchema
>
export type RemoveGameServerPayloadSchema = typeof removeGameServerPayloadSchema
