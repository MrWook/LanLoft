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
