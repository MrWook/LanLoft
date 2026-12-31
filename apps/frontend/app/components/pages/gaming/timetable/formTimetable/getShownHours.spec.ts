import { describe, expect, it } from 'vitest'
import getShownHours from './getShownHours'

// A wall clock in the zone of the party, Europe/Berlin, which is 2 hours ahead of UTC in October 2026
const berlin = (wallClock: string) =>
  new Date(Date.parse(`${wallClock.replace(' ', 'T')}Z`) - 2 * 60 * 60 * 1000)

const event = (start: Date, end: Date) => {
  return { start, end }
}

describe('getShownHours', () => {
  it('should show the whole day without events', () => {
    expect(getShownHours([], 'Europe/Berlin')).toEqual({ first: 0, count: 24 })
  })

  it('should show the hours from the earliest start to the latest end', () => {
    const events = [
      event(berlin('2026-10-16 16:00'), berlin('2026-10-16 19:00')),
      event(berlin('2026-10-17 11:00'), berlin('2026-10-17 15:00')),
      event(berlin('2026-10-17 19:00'), berlin('2026-10-17 21:00')),
    ]

    expect(getShownHours(events, 'Europe/Berlin')).toEqual({
      first: 11,
      count: 10,
    })
  })

  it.each([
    ['minutes', berlin('2026-10-16 20:30'), 21],
    ['seconds', berlin('2026-10-16 20:00:01'), 21],
    ['nothing', berlin('2026-10-16 20:00'), 20],
  ])(
    'should show the hour an event ends in when it ends with %s past it',
    (_, end, lastHour) => {
      const events = [
        event(berlin('2026-10-16 10:45'), end),
        event(berlin('2026-10-16 12:00'), berlin('2026-10-16 13:00')),
      ]

      const { first, count } = getShownHours(events, 'Europe/Berlin')

      expect([first, first + count]).toEqual([10, lastHour])
    },
  )

  it('should show the hour of an event at the end of the day', () => {
    const events = [
      event(berlin('2026-10-16 22:00'), berlin('2026-10-16 23:59')),
    ]

    expect(getShownHours(events, 'Europe/Berlin')).toEqual({
      first: 22,
      count: 2,
    })
  })

  it('should show at least one hour for an event without duration', () => {
    const events = [
      event(berlin('2026-10-16 18:00'), berlin('2026-10-16 18:00')),
    ]

    expect(getShownHours(events, 'Europe/Berlin')).toEqual({
      first: 18,
      count: 1,
    })
  })

  it.each([
    ['past midnight', berlin('2026-10-17 02:00')],
    ['until midnight', berlin('2026-10-17 00:00')],
  ])('should show the whole day for an event running %s', (_, end) => {
    const events = [
      event(berlin('2026-10-16 16:00'), berlin('2026-10-16 19:00')),
      event(berlin('2026-10-16 22:00'), end),
    ]

    expect(getShownHours(events, 'Europe/Berlin')).toEqual({
      first: 0,
      count: 24,
    })
  })

  it('should read the hours in the given zone', () => {
    const events = [
      event(new Date('2026-10-16T16:00:00Z'), new Date('2026-10-16T19:00:00Z')),
    ]

    expect(getShownHours(events, 'Europe/Berlin')).toEqual({
      first: 18,
      count: 3,
    })
    expect(getShownHours(events, 'America/New_York')).toEqual({
      first: 12,
      count: 3,
    })
  })
})
