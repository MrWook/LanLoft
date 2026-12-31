import { describe, expect, it } from 'vitest'
import { tz } from '@date-fns/tz'
import formatScreenTimeRange from './formatScreenTimeRange'

const inTimeZone = tz('Europe/Berlin')
const weekday = (date: Date) =>
  new Intl.DateTimeFormat('en', {
    weekday: 'short',
    timeZone: 'Europe/Berlin',
  }).format(date)

// a Friday, 14:00 in Berlin
const now = new Date('2019-11-22T13:00:00.000Z')

describe('formatScreenTimeRange', () => {
  it('should show the times only within the day of the screen', () => {
    expect(
      formatScreenTimeRange({
        start: '2019-11-22T10:00:00.000Z',
        end: '2019-11-22T15:00:00.000Z',
        now,
        inTimeZone,
        weekday,
      }),
    ).toBe('11:00 – 16:00')
  })

  it('should show a start without an end alone, with its day when it is not today', () => {
    const format = (start: string) =>
      formatScreenTimeRange({ start, now, inTimeZone, weekday })

    expect(format('2019-11-22T17:00:00.000Z')).toBe('18:00')
    expect(format('2019-11-23T08:00:00.000Z')).toBe('Sat 09:00')
  })

  it('should add the day to the end of a range that runs past midnight', () => {
    expect(
      formatScreenTimeRange({
        start: '2019-11-22T21:00:00.000Z',
        end: '2019-11-23T03:00:00.000Z',
        now,
        inTimeZone,
        weekday,
      }),
    ).toBe('22:00 – Sat 04:00')
  })

  it('should add the day to a range of tomorrow and leave it off its end on the same day', () => {
    expect(
      formatScreenTimeRange({
        start: '2019-11-23T08:00:00.000Z',
        end: '2019-11-23T09:00:00.000Z',
        now,
        inTimeZone,
        weekday,
      }),
    ).toBe('Sat 09:00 – 10:00')
  })

  it('should leave the day off an end of today after a start of yesterday', () => {
    expect(
      formatScreenTimeRange({
        start: '2019-11-21T22:00:00.000Z',
        end: '2019-11-22T02:00:00.000Z',
        now: new Date('2019-11-22T01:00:00.000Z'),
        inTimeZone,
        weekday,
      }),
    ).toBe('Thu 23:00 – 03:00')
  })

  it('should count the day in the zone of the party', () => {
    // still the 22nd in UTC, already the 23rd in Berlin
    expect(
      formatScreenTimeRange({
        start: '2019-11-22T23:30:00.000Z',
        end: '2019-11-23T00:30:00.000Z',
        now,
        inTimeZone,
        weekday,
      }),
    ).toBe('Sat 00:30 – 01:30')
  })
})
