import { isValid, parseISO, startOfDay } from 'date-fns'

// The announcements of the current LAN party start at 00:00 (the backend's time zone) of the start day of the
// `lanPartyStart` setting, but never later than today, so the organizers can try the feature before the event
// starts. Without a valid setting there is no start and every announcement counts.
const getAnnouncementsSince = (
  lanPartyStart: string | undefined,
  now: Date,
): Date | null => {
  // Only the date part: the seed stores YYYY-MM-DD, but saving /admin/settings stores a Date, which
  // serializes to UTC midnight of that day ("YYYY-MM-DDT00:00:00.000Z")
  const start = parseISO((lanPartyStart ?? '').slice(0, 10))
  if (!isValid(start)) {
    return null
  }

  const today = startOfDay(now)
  return start < today ? start : today
}

export default getAnnouncementsSince
