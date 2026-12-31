import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const closePollParamsSchema = Type.Object({
  id: Type.Number(),
})

export const closePollPayloadSchema = emptyResponseTypebox

export type ClosePollParamsSchema = Static<typeof closePollParamsSchema>
export type ClosePollPayloadSchema = typeof closePollPayloadSchema
