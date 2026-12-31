import { addDays, differenceInCalendarDays } from 'date-fns'
import { tz } from '@date-fns/tz'

const HOURS_PER_DAY = 24
const MS_PER_HOUR = 60 * 60 * 1000

// The first repeat of an announcement after `now`, never `sendAt` itself. A daily repeat (24 hours) keeps the wall clock
// of the time zone across a change of daylight saving time, any other rhythm steps by absolute hours.
const nextRepeatAt = (
  input: {
    readonly sendAt: Date
    readonly repeatEveryHours: number
    readonly now: Date
  },
  timeZone: string,
): Date => {
  const { sendAt, repeatEveryHours, now } = input

  // The schema bounds the rhythm; a caller that skips it would otherwise loop for ever or step by nothing.
  if (!Number.isInteger(repeatEveryHours) || repeatEveryHours < 1) {
    throw new RangeError(
      `The repeat rhythm must be a whole number of hours, got ${repeatEveryHours}`,
    )
  }

  if (repeatEveryHours !== HOURS_PER_DAY) {
    const step = repeatEveryHours * MS_PER_HOUR
    const steps = Math.max(
      1,
      Math.floor((now.getTime() - sendAt.getTime()) / step) + 1,
    )

    return new Date(sendAt.getTime() + steps * step)
  }

  const inTimeZone = tz(timeZone)
  // Start one day short of the calendar distance, so the loop below runs a few times instead of once per missed day
  let days = Math.max(
    1,
    differenceInCalendarDays(now, sendAt, { in: inTimeZone }) - 1,
  )
  let next = addDays(sendAt, days, { in: inTimeZone })

  while (next.getTime() <= now.getTime()) {
    days += 1
    next = addDays(sendAt, days, { in: inTimeZone })
  }

  // A plain Date, so the zone of the calculation doesn't travel on
  return new Date(next.getTime())
}

export default nextRepeatAt
