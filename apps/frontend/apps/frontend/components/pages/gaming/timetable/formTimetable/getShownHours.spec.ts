import { describe, expect, it } from 'vitest'
import getShownHours from './getShownHours'

const event = (start: Date, end: Date) => {
  return { start, end }
}

describe('getShownHours', () => {
  it('should show the whole day without events', () => {
    expect(getShownHours([])).toEqual({ first: 0, count: 24 })
  })

  it('should show the hours from the earliest start to the latest end', () => {
    const events = [
      event(new Date(2026, 9, 16, 16, 0), new Date(2026, 9, 16, 19, 0)),
      event(new Date(2026, 9, 17, 11, 0), new Date(2026, 9, 17, 15, 0)),
      event(new Date(2026, 9, 17, 19, 0), new Date(2026, 9, 17, 21, 0)),
    ]

    expect(getShownHours(events)).toEqual({ first: 11, count: 10 })
  })

  it.each([
    ['minutes', new Date(2026, 9, 16, 20, 30), 21],
    ['seconds', new Date(2026, 9, 16, 20, 0, 1), 21],
    ['nothing', new Date(2026, 9, 16, 20, 0), 20],
  ])(
    'should show the hour an event ends in when it ends with %s past it',
    (_, end, lastHour) => {
      const events = [
        event(new Date(2026, 9, 16, 10, 45), end),
        event(new Date(2026, 9, 16, 12, 0), new Date(2026, 9, 16, 13, 0)),
      ]

      const { first, count } = getShownHours(events)

      expect([first, first + count]).toEqual([10, lastHour])
    },
  )

  it('should show the hour of an event at the end of the day', () => {
    const events = [
      event(new Date(2026, 9, 16, 22, 0), new Date(2026, 9, 16, 23, 59)),
    ]

    expect(getShownHours(events)).toEqual({ first: 22, count: 2 })
  })

  it('should show at least one hour for an event without duration', () => {
    const events = [
      event(new Date(2026, 9, 16, 18, 0), new Date(2026, 9, 16, 18, 0)),
    ]

    expect(getShownHours(events)).toEqual({ first: 18, count: 1 })
  })

  it.each([
    ['past midnight', new Date(2026, 9, 17, 2, 0)],
    ['until midnight', new Date(2026, 9, 17, 0, 0)],
  ])('should show the whole day for an event running %s', (_, end) => {
    const events = [
      event(new Date(2026, 9, 16, 16, 0), new Date(2026, 9, 16, 19, 0)),
      event(new Date(2026, 9, 16, 22, 0), end),
    ]

    expect(getShownHours(events)).toEqual({ first: 0, count: 24 })
  })
})
