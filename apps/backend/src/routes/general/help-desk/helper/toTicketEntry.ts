import {
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { HelpDeskTicketRow } from '../../../../db/repository/HelpDeskTickets'

// A deleted claimer leaves claimedByUserId null (the foreign key sets it so), but the guard keeps a row whose claimer
// columns are gone from showing a claimed ticket nobody holds.
const toTicketEntry = (row: HelpDeskTicketRow): HelpDeskTicketEntry => {
  const claimer =
    row.claimedByUserId !== null && row.claimerUsername !== null
      ? {
          id: row.claimedByUserId,
          displayName: row.claimerNickname ?? row.claimerUsername,
        }
      : null
  let status = HelpDeskStatus.OPEN
  if (row.closedAt !== null) {
    status = HelpDeskStatus.CLOSED
  } else if (claimer !== null) {
    status = HelpDeskStatus.CLAIMED
  }

  return {
    id: row.id,
    category: row.category,
    text: row.text,
    seat: row.seatLabel,
    status,
    createdAt: row.createdAt.toISOString(),
    claimedAt: claimer !== null ? (row.claimedAt?.toISOString() ?? null) : null,
    closedAt: row.closedAt?.toISOString() ?? null,
    answer: row.answer,
    imageUrl:
      row.imageFileId === null
        ? null
        : `/api/general/help-desk/${row.id.toString()}/image`,
    userId: row.userId,
    claimedName: row.claimedName,
    asker: {
      id: row.userId,
      // Without a user, the name typed into the forgotten-password request is all there is.
      displayName:
        row.askerNickname ?? row.askerUsername ?? row.claimedName ?? '',
    },
    claimer,
    currentSeat:
      row.currentSeatId !== null && row.currentSeatLabel !== null
        ? { id: row.currentSeatId, label: row.currentSeatLabel }
        : null,
  }
}

export default toTicketEntry
