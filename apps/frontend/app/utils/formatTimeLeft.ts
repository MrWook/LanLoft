type Translate = (
  key: string,
  named: Readonly<Record<string, number>>,
) => string

const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR

// The time until a deadline in words ("2 h 30 min", "5 min"), never below 0 min. Rounded up, so the last minute before
// the deadline does not read 0 min. From a day on there is none, since an hour count past 24 read as a clock time
// ("26:30 h") and every countdown stands next to the deadline's date, which says enough that far out.
export default function formatTimeLeft(
  until: string,
  now: Readonly<Date>,
  t: Translate,
): string | null {
  const minutes = Math.max(
    0,
    Math.ceil((Date.parse(until) - now.getTime()) / 60000),
  )
  if (minutes >= MINUTES_PER_DAY) {
    return null
  }
  if (minutes < MINUTES_PER_HOUR) {
    return t('timeLeft.minutes', { minutes })
  }
  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  const restMinutes = minutes % MINUTES_PER_HOUR
  if (restMinutes === 0) {
    return t('timeLeft.hours', { hours })
  }
  return t('timeLeft.hoursMinutes', { hours, minutes: restMinutes })
}
