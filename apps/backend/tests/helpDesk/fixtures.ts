import type { HelpDeskTicketRow } from '../../src/db/repository/HelpDeskTickets'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'

// An open ticket as the repository lists it
export const ticketRow = (
  overrides: Partial<HelpDeskTicketRow> = {},
): HelpDeskTicketRow => ({
  id: 9,
  userId: 5,
  claimedName: null,
  category: HelpDeskCategory.NETWORK,
  text: 'need a cable',
  seatLabel: 'A3',
  createdAt: new Date('2026-11-21T10:00:00.000Z'),
  queuedAt: new Date('2026-11-21T10:00:00.000Z'),
  reminderStage: 0,
  claimedByUserId: null,
  claimedAt: null,
  closedAt: null,
  answer: null,
  imageFileId: null,
  askerUsername: 'user1',
  askerNickname: null,
  claimerUsername: null,
  claimerNickname: null,
  currentSeatId: null,
  currentSeatLabel: null,
  ...overrides,
})
