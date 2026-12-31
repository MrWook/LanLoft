import { format, isSameDay } from 'date-fns'
import type { tz } from '@date-fns/tz'

interface DayTime {
  readonly date: string
  // the viewer's clock, a time on its day goes without the day
  readonly now: Date
  readonly inTimeZone: ReturnType<typeof tz>
  // the short weekday, $d(date, 'weekDayShort') of the caller
  readonly weekday: (date: Date) => string
}

// A time of day, with the weekday when it is not today's, so "13:40" of yesterday doesn't read as an hour ago. The
// playing chips and the game searches show when something began this way.
export default function formatDayTime({
  date,
  now,
  inTimeZone,
  weekday,
}: DayTime): string {
  const shown = new Date(date)
  const options = { in: inTimeZone }
  const time = format(shown, 'HH:mm', options)
  return isSameDay(shown, now, options) ? time : `${weekday(shown)} ${time}`
}
