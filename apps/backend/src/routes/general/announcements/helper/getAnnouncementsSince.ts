import { isValid, parseISO, startOfDay } from 'date-fns'

// The announcements of the current LAN party start on the start day of the `lanPartyStart` setting (a
// YYYY-MM-DD date), but never later than today, so the organizers can try the feature before the event starts.
// Without a valid setting there is no start and every announcement counts.
const getAnnouncementsSince = (
  lanPartyStart: string | undefined,
  now: Date,
): Date | null => {
  const start = parseISO(lanPartyStart ?? '')
  if (!isValid(start)) {
    return null
  }

  const today = startOfDay(now)
  return start < today ? start : today
}

export default getAnnouncementsSince
