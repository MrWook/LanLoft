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
    const threeHourly = nextRepeatAt(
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

    expect(threeHourly.toISOString()).toBe('2026-11-28T13:00:00.000Z')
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

  it('steps a daily repeat over several days across the spring-forward change', () => {
    // 22:00 in Berlin: 21:00 UTC in winter time, 20:00 UTC after the change on 2026-03-29
    const next = nextRepeatAt(
      {
        sendAt: new Date('2026-03-27T21:00:00.000Z'),
        repeatEveryHours: 24,
        now: new Date('2026-03-30T10:00:00.000Z'),
      },
      'Europe/Berlin',
    )

    expect(next.toISOString()).toBe('2026-03-30T20:00:00.000Z')
  })

  it('moves a daily repeat of the skipped hour to the hour after the gap', () => {
    // 02:30 in Berlin does not exist on 2026-03-29, the clock jumps from 02:00 to 03:00
    const next = nextRepeatAt(
      {
        sendAt: new Date('2026-03-28T01:30:00.000Z'),
        repeatEveryHours: 24,
        now: new Date('2026-03-28T01:30:30.000Z'),
      },
      'Europe/Berlin',
    )

    expect(next.toISOString()).toBe('2026-03-29T01:30:00.000Z')
  })

  it.each([0, -1, 1.5, Number.NaN])(
    'refuses the rhythm of %s hours',
    (repeatEveryHours) => {
      expect(() =>
        nextRepeatAt(
          {
            sendAt: new Date('2026-11-27T10:00:00.000Z'),
            repeatEveryHours,
            now: new Date('2026-11-27T10:00:30.000Z'),
          },
          'Europe/Berlin',
        ),
      ).toThrow(RangeError)
    },
  )
})
