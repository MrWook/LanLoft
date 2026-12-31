import { format, isSameDay } from 'date-fns'
import type { tz } from '@date-fns/tz'

interface TimeRange {
  readonly start: string
  // a tournament has a start and no end, its start goes alone
  readonly end?: string
  // the screen's clock, a time on its day goes without the day
  readonly now: Date
  readonly inTimeZone: ReturnType<typeof tz>
  // the short weekday, $d(date, 'weekDayShort') of the caller
  readonly weekday: (date: Date) => string
}

// The big screen shows a time without a day as long as it is on today's date. A night shift or a "next" of tomorrow
// morning gets the day, so the hall does not read "22:00 – 04:00" as a range that ends before it starts, and the end
// gets it only when its day is neither today's nor the start's.
export default function formatScreenTimeRange({
  start,
  end,
  now,
  inTimeZone,
  weekday,
}: TimeRange): string {
  const startDate = new Date(start)
  const options = { in: inTimeZone }
  const withDay = (date: Date, isOwnDay: boolean) => {
    const time = format(date, 'HH:mm', options)
    return isOwnDay ? time : `${weekday(date)} ${time}`
  }
  const isStartToday = isSameDay(startDate, now, options)
  if (end === undefined) {
    return withDay(startDate, isStartToday)
  }
  const endDate = new Date(end)
  const isEndShownDay =
    isSameDay(endDate, now, options) || isSameDay(endDate, startDate, options)
  return `${withDay(startDate, isStartToday)} – ${withDay(endDate, isEndShownDay)}`
}
