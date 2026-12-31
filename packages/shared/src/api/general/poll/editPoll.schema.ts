import { Type, type Static } from '@fastify/type-provider-typebox'
import {
  POLL_MAX_ITEMS,
  POLL_MIN_ITEMS,
  pollDescriptionTypebox,
  pollItemNameTypebox,
  pollTitleTypebox,
} from './pollFields.schema'

export const editPollParamsSchema = Type.Object({
  id: Type.Number(),
})

// An item with an id renames that item of the poll, one without is added, and the items of the poll that are
// missing are removed together with their votes
export const editPollItemEntry = Type.Object({
  id: Type.Optional(Type.Number()),
  name: pollItemNameTypebox,
})
export type EditPollItemEntry = Static<typeof editPollItemEntry>

export const editPollBodySchema = Type.Object({
  title: pollTitleTypebox,
  description: pollDescriptionTypebox,
  expires: Type.String({ format: 'date-time' }),
  multiSelect: Type.Boolean(),
  items: Type.Array(editPollItemEntry, {
    minItems: POLL_MIN_ITEMS,
    maxItems: POLL_MAX_ITEMS,
  }),
})

export const editPollPayloadSchema = Type.Object({ id: Type.Number() })

export type EditPollParamsSchema = Static<typeof editPollParamsSchema>
export type EditPollBodySchema = Static<typeof editPollBodySchema>
export type EditPollPayloadSchema = Static<typeof editPollPayloadSchema>
