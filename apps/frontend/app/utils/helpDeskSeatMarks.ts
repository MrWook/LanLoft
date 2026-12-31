import {
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'

export interface SeatMark {
  // untaken as soon as one request of the seat has nobody on it
  state: 'untaken' | 'claimed'
  count: number
  ticketIds: readonly number[]
}

type QueueEntry = Pick<HelpDeskTicketEntry, 'id' | 'status' | 'currentSeat'>

// The plan draws a seat under the key `s<id>`. The mark follows the seat the asker has now, so an asker without one
// and a closed ticket leave no mark.
export const helpDeskSeatMarks = (
  queue: readonly QueueEntry[],
): Partial<Record<string, SeatMark>> => {
  const marks: Partial<Record<string, SeatMark>> = {}
  for (const entry of queue) {
    if (entry.status === HelpDeskStatus.CLOSED || entry.currentSeat === null) {
      continue
    }
    const key = `s${entry.currentSeat.id}`
    const before = marks[key]
    const isUntaken =
      entry.status === HelpDeskStatus.OPEN || before?.state === 'untaken'
    marks[key] = {
      state: isUntaken ? 'untaken' : 'claimed',
      count: (before?.count ?? 0) + 1,
      ticketIds: [...(before?.ticketIds ?? []), entry.id],
    }
  }
  return marks
}
