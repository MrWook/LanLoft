import { describe, expect, it } from 'vitest'
import { HelpDeskStatus } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import { ticketRow } from '../../../../../tests/helpDesk/fixtures'
import toTicketEntry from './toTicketEntry'

describe('toTicketEntry', () => {
  it('derives open, claimed and closed', () => {
    const claim = {
      claimedByUserId: 7,
      claimedAt: new Date('2026-11-21T10:05:00.000Z'),
      claimerUsername: 'orga',
      claimerNickname: 'Helper',
    }

    expect(toTicketEntry(ticketRow())).toEqual({
      id: 9,
      category: 'network',
      text: 'need a cable',
      seat: 'A3',
      status: HelpDeskStatus.OPEN,
      createdAt: '2026-11-21T10:00:00.000Z',
      claimedAt: null,
      closedAt: null,
      answer: null,
      imageUrl: null,
      userId: 5,
      claimedName: null,
      asker: { id: 5, displayName: 'user1' },
      claimer: null,
      currentSeat: null,
    })
    expect(toTicketEntry(ticketRow(claim))).toMatchObject({
      status: HelpDeskStatus.CLAIMED,
      claimedAt: '2026-11-21T10:05:00.000Z',
      claimer: { id: 7, displayName: 'Helper' },
    })
    expect(
      toTicketEntry(
        ticketRow({
          ...claim,
          claimerNickname: null,
          closedAt: new Date('2026-11-21T10:30:00.000Z'),
        }),
      ),
    ).toMatchObject({
      status: HelpDeskStatus.CLOSED,
      closedAt: '2026-11-21T10:30:00.000Z',
      claimer: { id: 7, displayName: 'orga' },
    })
  })

  it('returns the answer of a closed ticket', () => {
    expect(toTicketEntry(ticketRow({ answer: 'Restart it.' })).answer).toBe(
      'Restart it.',
    )
  })

  it('links the picture of a ticket that has one', () => {
    expect(toTicketEntry(ticketRow({ imageFileId: 31 })).imageUrl).toBe(
      '/api/general/help-desk/9/image',
    )
  })

  it('uses the nickname of the asker before the username', () => {
    expect(
      toTicketEntry(ticketRow({ askerNickname: 'Nick' })).asker.displayName,
    ).toBe('Nick')
  })

  it('reports no claim time when the claimer is gone', () => {
    const entry = toTicketEntry(
      ticketRow({
        claimedByUserId: null,
        claimedAt: new Date('2026-11-21T10:05:00.000Z'),
        claimerUsername: null,
      }),
    )

    expect(entry.status).toBe(HelpDeskStatus.OPEN)
    expect(entry.claimedAt).toBeNull()
  })

  it('treats a claimed ticket without a claimer as open', () => {
    const entry = toTicketEntry(
      ticketRow({ claimedByUserId: 7, claimerUsername: null }),
    )

    expect(entry.status).toBe(HelpDeskStatus.OPEN)
    expect(entry.claimer).toBeNull()
  })

  it("returns the asker's current seat", () => {
    const entry = toTicketEntry(
      ticketRow({ currentSeatId: 12, currentSeatLabel: 'C12' }),
    )

    expect(entry.currentSeat).toEqual({ id: 12, label: 'C12' })
  })

  it('returns no current seat without one', () => {
    expect(toTicketEntry(ticketRow()).currentSeat).toBeNull()
  })

  it('returns the stored label beside a different current seat', () => {
    const entry = toTicketEntry(
      ticketRow({
        seatLabel: 'A3',
        currentSeatId: 40,
        currentSeatLabel: 'D3',
      }),
    )

    expect(entry.seat).toBe('A3')
    expect(entry.currentSeat).toEqual({ id: 40, label: 'D3' })
  })

  it('names the asker of a ticket without a user by the typed name', () => {
    expect(
      toTicketEntry(
        ticketRow({
          userId: null,
          claimedName: 'Forgetful',
          askerUsername: null,
          askerNickname: null,
        }),
      ),
    ).toMatchObject({
      userId: null,
      claimedName: 'Forgetful',
      asker: { id: null, displayName: 'Forgetful' },
    })
  })
})
