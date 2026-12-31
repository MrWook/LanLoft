import { Type, type Static } from '@fastify/type-provider-typebox'
import {
  POLL_MAX_ITEMS,
  POLL_MIN_ITEMS,
  pollDescriptionTypebox,
  pollItemNameTypebox,
  pollTitleTypebox,
} from './pollFields.schema'

export const createPollBodySchema = Type.Object({
  title: pollTitleTypebox,
  description: pollDescriptionTypebox,
  expires: Type.String({ format: 'date-time' }),
  multiSelect: Type.Boolean(),
  // the names of the items in their order
  items: Type.Array(pollItemNameTypebox, {
    minItems: POLL_MIN_ITEMS,
    maxItems: POLL_MAX_ITEMS,
  }),
})
export const createPollPayloadSchema = Type.Object({ id: Type.Number() })

export type CreatePollBodySchema = Static<typeof createPollBodySchema>
export type CreatePollPayloadSchema = Static<typeof createPollPayloadSchema>
