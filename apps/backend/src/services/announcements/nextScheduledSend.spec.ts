import { describe, expect, it } from 'vitest'
import nextScheduledSend, {
  type PartySchedule,
  type RepeatingEntry,
} from './nextScheduledSend'

const schedule: PartySchedule = {
  partyEnd: new Date('2026-11-29T00:00:00.000Z'),
  timeZone: 'UTC',
}
const now = new Date('2026-11-27T10:00:30.000Z')

const entry = (until: Date | null): RepeatingEntry => ({
  sendAt: new Date('2026-11-27T10:00:00.000Z'),
  anchorAt: new Date('2026-11-27T10:00:00.000Z'),
  everyHours: 3,
  until,
})

describe('nextScheduledSend', () => {
  it('moves to the next repeat while it is before the end of the party', () => {
    const next = nextScheduledSend(entry(null), schedule, now)

    expect(next?.toISOString()).toBe('2026-11-27T13:00:00.000Z')
  })

  it('ends a series without an end when the next repeat is not before the end of the party', () => {
    const next = nextScheduledSend(
      entry(null),
      { ...schedule, partyEnd: new Date('2026-11-27T13:00:00.000Z') },
      now,
    )

    expect(next).toBeNull()
  })

  it('ends a series without an end when the party end is unknown', () => {
    expect(
      nextScheduledSend(entry(null), { ...schedule, partyEnd: null }, now),
    ).toBeNull()
  })

  it('includes a repeat at exactly the explicit end', () => {
    const next = nextScheduledSend(
      entry(new Date('2026-11-27T13:00:00.000Z')),
      schedule,
      now,
    )

    expect(next?.toISOString()).toBe('2026-11-27T13:00:00.000Z')
  })

  it('ends a series when the next repeat is past the explicit end, whatever the party end is', () => {
    const next = nextScheduledSend(
      entry(new Date('2026-11-27T12:59:59.000Z')),
      schedule,
      now,
    )

    expect(next).toBeNull()
  })

  it('takes the party end of the schedule it is given on every call', () => {
    const early = nextScheduledSend(
      entry(null),
      { ...schedule, partyEnd: new Date('2026-11-27T12:00:00.000Z') },
      now,
    )
    const late = nextScheduledSend(entry(null), schedule, now)

    expect(early).toBeNull()
    expect(late).not.toBeNull()
  })

  it('keeps the wall clock of the anchor after a daily repeat moved past the skipped hour', () => {
    // Set for 02:30 in Berlin, which 2026-03-29 skips: that send ran at 03:30, the next ones return to 02:30
    const berlin: PartySchedule = {
      partyEnd: new Date('2026-04-05T00:00:00.000Z'),
      timeZone: 'Europe/Berlin',
    }
    const afterGap: RepeatingEntry = {
      sendAt: new Date('2026-03-29T01:30:00.000Z'),
      anchorAt: new Date('2026-03-28T01:30:00.000Z'),
      everyHours: 24,
      until: null,
    }

    const next = nextScheduledSend(
      afterGap,
      berlin,
      new Date('2026-03-29T01:30:30.000Z'),
    )

    expect(next?.toISOString()).toBe('2026-03-30T00:30:00.000Z')
  })

  it('never moves a repeat back to or before the send it follows', () => {
    // A send that ran early, while the entry still points at its own time, moves past it and not onto it
    const next = nextScheduledSend(
      { ...entry(null), anchorAt: new Date('2026-11-27T07:00:00.000Z') },
      schedule,
      new Date('2026-11-27T09:59:00.000Z'),
    )

    expect(next?.toISOString()).toBe('2026-11-27T13:00:00.000Z')
  })
})
