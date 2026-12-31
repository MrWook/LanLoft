import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removePollParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removePollPayloadSchema = emptyResponseTypebox

export type RemovePollParamsSchema = Static<typeof removePollParamsSchema>
export type RemovePollPayloadSchema = typeof removePollPayloadSchema
