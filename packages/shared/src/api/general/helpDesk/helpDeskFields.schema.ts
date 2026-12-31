import { type Static, Type } from '@fastify/type-provider-typebox'
import { HELP_DESK_REPLY_TEXT_MAX_LENGTH } from '../../admin/helpDeskReplies/helpDeskReplies.schema'

export enum HelpDeskCategory {
  HARDWARE = 'hardware',
  NETWORK = 'network',
  SUPPLIES = 'supplies',
  OTHER = 'other',
}

export enum HelpDeskStatus {
  OPEN = 'open',
  CLAIMED = 'claimed',
  CLOSED = 'closed',
}

// The length of the varchar column helpDeskTickets.text
export const HELP_DESK_TEXT_MAX_LENGTH = 500

// So one attendee can't flood the queue of the orga
export const HELP_DESK_MAX_OPEN_PER_USER = 3

// The largest picture on a ticket, as the help desk form and the backend both check it
export const HELP_DESK_IMAGE_MAX_BYTES = 8 * 1024 * 1024

export const helpDeskTicketParamsSchema = Type.Object({ id: Type.Number() })

// The orga on duty may answer when closing. A client that sends no body is served too: the route fills in an empty one.
export const helpDeskCloseBodySchema = Type.Object(
  {
    answer: Type.Optional(
      Type.String({
        // a blank answer would reach the asker as a push without a word
        pattern: '\\S',
        maxLength: HELP_DESK_REPLY_TEXT_MAX_LENGTH,
      }),
    ),
  },
  { additionalProperties: false },
)

export type HelpDeskCloseBody = Static<typeof helpDeskCloseBodySchema>

const helpDeskPerson = Type.Object({
  id: Type.Number(),
  // the nickname, or the username without one
  displayName: Type.String(),
})

export const helpDeskTicketEntry = Type.Object({
  id: Type.Number(),
  category: Type.Enum(HelpDeskCategory),
  text: Type.String(),
  // the seat the asker had when they filed the ticket, null without one
  seat: Type.Union([Type.String(), Type.Null()]),
  status: Type.Enum(HelpDeskStatus),
  createdAt: Type.String({ format: 'date-time' }),
  claimedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  closedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  // what the orga on duty answered when closing, null for a close without one and for a withdrawal
  answer: Type.Union([Type.String(), Type.Null()]),
  // where the picture of the ticket is served, null without one; only the asker and the orga on duty may open it
  imageUrl: Type.Union([Type.String(), Type.Null()]),
  asker: helpDeskPerson,
  // null while nobody holds the ticket, also after the claimer was deleted
  claimer: Type.Union([helpDeskPerson, Type.Null()]),
  // the seat the asker has now on the active plan, null without one; it can differ from `seat`, the one of the filing
  currentSeat: Type.Union([
    Type.Object({ id: Type.Number(), label: Type.String() }),
    Type.Null(),
  ]),
})
export type HelpDeskTicketEntry = Static<typeof helpDeskTicketEntry>
