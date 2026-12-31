import { describe, expect, it } from 'vitest'
import nextRepeatAt from './nextRepeatAt'

describe('nextRepeatAt', () => {
  it('moves a daily repeat to the next day', () => {
    const next = nextRepeatAt(
      {
        sendAt: new Date('2026-11-27T21:00:00.000Z'),
        repeatEveryHours: 24,
        now: new Date('2026-11-27T21:00:30.000Z'),
      },
      'Europe/Berlin',
    )

    expect(next.toISOString()).toBe('2026-11-28T21:00:00.000Z')
  })

  it('moves a daily repeat across the DST change', () => {
    // 22:00 in Berlin: 20:00 UTC in summer time, 21:00 UTC after the change on 2026-10-25
    const first = nextRepeatAt(
      {
        sendAt: new Date('2026-10-24T20:00:00.000Z'),
        repeatEveryHours: 24,
        now: new Date('2026-10-24T20:00:30.000Z'),
      },
      'Europe/Berlin',
    )
    const second = nextRepeatAt(
      {
        sendAt: first,
        repeatEveryHours: 24,
        now: new Date('2026-10-25T21:00:30.000Z'),
      },
      'Europe/Berlin',
    )

    expect(first.toISOString()).toBe('2026-10-25T21:00:00.000Z')
    expect(second.toISOString()).toBe('2026-10-26T21:00:00.000Z')
  })

  it('moves by 3 hours', () => {
    const next = nextRepeatAt(
      {
        sendAt: new Date('2026-11-27T10:00:00.000Z'),
        repeatEveryHours: 3,
        now: new Date('2026-11-27T10:00:30.000Z'),
      },
      'Europe/Berlin',
    )

    expect(next.toISOString()).toBe('2026-11-27T13:00:00.000Z')
  })

  it('skips the missed repeats to the first future one', () => {
    const hourly = nextRepeatAt(
      {
        sendAt: new Date('2026-11-27T10:00:00.000Z'),
        repeatEveryHours: 3,
        now: new Date('2026-11-28T10:30:00.000Z'),
      },
      'Europe/Berlin',
    )
    const daily = nextRepeatAt(
      {
        sendAt: new Date('2026-11-20T21:00:00.000Z'),
        repeatEveryHours: 24,
        now: new Date('2026-11-27T21:30:00.000Z'),
      },
      'Europe/Berlin',
    )

    expect(hourly.toISOString()).toBe('2026-11-28T13:00:00.000Z')
    expect(daily.toISOString()).toBe('2026-11-28T21:00:00.000Z')
  })

  it('returns a repeat strictly after now when now is exactly a repeat', () => {
    const next = nextRepeatAt(
      {
        sendAt: new Date('2026-11-27T10:00:00.000Z'),
        repeatEveryHours: 3,
        now: new Date('2026-11-27T13:00:00.000Z'),
      },
      'Europe/Berlin',
    )

    expect(next.toISOString()).toBe('2026-11-27T16:00:00.000Z')
  })
})
