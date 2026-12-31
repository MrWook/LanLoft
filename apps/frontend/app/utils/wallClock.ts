import { tzOffset } from '@date-fns/tz'

// The wall clock of an instant in a time zone, e.g. '2019-11-22 14:00', and back. The timetable calendar (VCalendar
// knows no zone) and the day and time fields of its dialog take a wall clock, which this gives in the zone of the LAN
// party. It shifts plain dates by the zone's offset instead of using a TZDate: Playwright's fake clock, which the
// visual tests run on, replaces Date with a function, and a TZDate built on top of it loses its zone.
const MINUTE = 60 * 1000

export const toWallClock = (date: Date, timeZone: string): string => {
  const shifted = new Date(date.getTime() + tzOffset(timeZone, date) * MINUTE)
  return shifted.toISOString().slice(0, 16).replace('T', ' ')
}

// The instant of a wall clock ('yyyy-MM-dd HH:mm') in a zone. The offset of the guess is the right one except next
// to a change of the clock, so it is taken once more at the result. A time the clock skips (02:30 when it springs
// forward) comes out an hour later, one it passes twice (02:30 when it falls back) as the second.
export const fromWallClock = (wallClock: string, timeZone: string): Date => {
  const asUtc = new Date(`${wallClock.replace(' ', 'T')}:00.000Z`).getTime()
  const guess = asUtc - tzOffset(timeZone, new Date(asUtc)) * MINUTE
  return new Date(asUtc - tzOffset(timeZone, new Date(guess)) * MINUTE)
}

// The calendar days from start to end, both included, as 'yyyy-MM-dd'. The party days are held as midnight UTC, so
// they are counted in UTC.
export const eachPartyDay = (start: Date, end: Date): string[] => {
  const days: string[] = []
  const day = new Date(start.toISOString().slice(0, 10))
  while (day.getTime() <= end.getTime()) {
    days.push(day.toISOString().slice(0, 10))
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return days
}

// The value of a datetime-local field ('2019-11-22T15:00') for an instant, and back. The field knows no zone, and the
// browser would read it in the device's, so the dialogs read and fill it as a wall clock of the party's zone, which
// is the zone every page shows. An empty or unreadable value gives an invalid date, like `new Date(value)` would, so a
// comparison with it fails.
const DATE_TIME_FIELD_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

export const toDateTimeField = (date: Date, timeZone: string): string =>
  toWallClock(date, timeZone).replace(' ', 'T')

export const fromDateTimeField = (value: string, timeZone: string): Date =>
  DATE_TIME_FIELD_PATTERN.test(value)
    ? fromWallClock(value.replace('T', ' '), timeZone)
    : new Date(Number.NaN)
