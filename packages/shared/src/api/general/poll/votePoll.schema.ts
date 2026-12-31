import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { POLL_MAX_ITEMS } from './pollFields.schema'

export const votePollParamsSchema = Type.Object({
  id: Type.Number(),
})

// All items a user votes for at once, exactly one unless the poll is multiSelect. A vote is final.
export const votePollBodySchema = Type.Object({
  itemIds: Type.Array(Type.Number(), {
    minItems: 1,
    maxItems: POLL_MAX_ITEMS,
    uniqueItems: true,
  }),
})

export const votePollPayloadSchema = emptyResponseTypebox

export type VotePollParamsSchema = Static<typeof votePollParamsSchema>
export type VotePollBodySchema = Static<typeof votePollBodySchema>
export type VotePollPayloadSchema = typeof votePollPayloadSchema
