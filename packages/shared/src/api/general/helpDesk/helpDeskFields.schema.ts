import { type Static, Type } from '@fastify/type-provider-typebox'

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

export const helpDeskTicketParamsSchema = Type.Object({ id: Type.Number() })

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
  asker: helpDeskPerson,
  // null while nobody holds the ticket, also after the claimer was deleted
  claimer: Type.Union([helpDeskPerson, Type.Null()]),
})
export type HelpDeskTicketEntry = Static<typeof helpDeskTicketEntry>
