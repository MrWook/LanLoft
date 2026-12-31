import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeTimetableParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeTimetablePayloadSchema = emptyResponseTypebox

export type RemoveTimetableParamsSchema = Static<
  typeof removeTimetableParamsSchema
>
export type RemoveTimetablePayloadSchema = typeof removeTimetablePayloadSchema
