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
})
