import { describe, expect, it } from 'vitest'
import { HelpDeskStatus } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import { helpDeskSeatMarks } from './helpDeskSeatMarks'

const entry = (
  id: number,
  status: HelpDeskStatus,
  seatId: number | null,
): Parameters<typeof helpDeskSeatMarks>[0][number] => ({
  id,
  status,
  currentSeat: seatId === null ? null : { id: seatId, label: `S${seatId}` },
})

describe('helpDeskSeatMarks', () => {
  it('marks a seat with two requests', () => {
    const marks = helpDeskSeatMarks([
      entry(1, HelpDeskStatus.CLAIMED, 10),
      entry(2, HelpDeskStatus.OPEN, 10),
    ])

    expect(marks).toEqual({
      s10: { state: 'untaken', count: 2, ticketIds: [1, 2] },
    })
  })

  it('marks a seat claimed when every request is claimed', () => {
    expect(helpDeskSeatMarks([entry(1, HelpDeskStatus.CLAIMED, 10)])).toEqual({
      s10: { state: 'claimed', count: 1, ticketIds: [1] },
    })
  })

  it('skips an asker without a seat', () => {
    expect(helpDeskSeatMarks([entry(1, HelpDeskStatus.OPEN, null)])).toEqual({})
  })

  it('skips a closed ticket', () => {
    expect(helpDeskSeatMarks([entry(1, HelpDeskStatus.CLOSED, 10)])).toEqual({})
  })
})
