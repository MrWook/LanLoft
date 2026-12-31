import { isValid, parseISO, startOfDay } from 'date-fns'
import { tz } from '@date-fns/tz'

// The announcements of the current LAN party start at 00:00 of the start day of the `lanPartyStart` setting, in the
// party's time zone, but never later than today, so the organizers can try the feature before the event starts.
// Without a valid setting there is no start and every announcement counts.
const getAnnouncementsSince = (
  lanPartyStart: string | undefined,
  now: Date,
  timeZone: string,
): Date | null => {
  const inTimeZone = tz(timeZone)
  // Only the date part: the settings store YYYY-MM-DD, an older save stored the UTC midnight of that day
  // ("YYYY-MM-DDT00:00:00.000Z")
  const start = parseISO((lanPartyStart ?? '').slice(0, 10), { in: inTimeZone })
  if (!isValid(start)) {
    return null
  }

  const today = startOfDay(now, { in: inTimeZone })
  // a plain Date, so the zone of the calculation doesn't travel into the query
  return new Date(start < today ? start.getTime() : today.getTime())
}

export default getAnnouncementsSince
