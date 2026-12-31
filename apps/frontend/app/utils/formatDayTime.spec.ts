import { describe, expect, it } from 'vitest'
import { tz } from '@date-fns/tz'
import formatDayTime from './formatDayTime'

const inTimeZone = tz('Europe/Berlin')
const weekday = (date: Date) =>
  new Intl.DateTimeFormat('en', {
    weekday: 'short',
    timeZone: 'Europe/Berlin',
  }).format(date)

// a Friday, 14:00 in Berlin
const now = new Date('2019-11-22T13:00:00.000Z')

describe('formatDayTime', () => {
  it('should show only the time on the day of the viewer', () => {
    expect(
      formatDayTime({
        date: '2019-11-22T09:40:00.000Z',
        now,
        inTimeZone,
        weekday,
      }),
    ).toBe('10:40')
  })

  it('should add the weekday to a time of another day', () => {
    expect(
      formatDayTime({
        date: '2019-11-21T22:15:00.000Z',
        now,
        inTimeZone,
        weekday,
      }),
    ).toBe('Thu 23:15')
  })

  // 23:30 UTC is already the next day in Berlin
  it('should read the day in the time zone of the party', () => {
    expect(
      formatDayTime({
        date: '2019-11-21T23:30:00.000Z',
        now,
        inTimeZone,
        weekday,
      }),
    ).toBe('00:30')
  })
})
