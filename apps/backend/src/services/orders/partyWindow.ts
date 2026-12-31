import { addDays, isValid, parseISO } from 'date-fns'
import { tz } from '@date-fns/tz'

// The party runs from 00:00 of the `lanPartyStart` day to 00:00 of the day after the `lanPartyEnd` day, both read in
// the party's time zone. Null for a missing or unreadable date and for an end before the start.
const partyWindow = (
  lanPartyStart: string | undefined,
  lanPartyEnd: string | undefined,
  timeZone: string,
): { start: Date; end: Date } | null => {
  const inTimeZone = tz(timeZone)
  // Only the date part: an older save stored the UTC midnight of the day ("YYYY-MM-DDT00:00:00.000Z")
  const start = parseISO((lanPartyStart ?? '').slice(0, 10), {
    in: inTimeZone,
  })
  const endDay = parseISO((lanPartyEnd ?? '').slice(0, 10), {
    in: inTimeZone,
  })

  if (!isValid(start) || !isValid(endDay) || endDay < start) {
    return null
  }

  // Plain Dates, so the zone of the calculation doesn't travel on
  return {
    start: new Date(start.getTime()),
    end: new Date(addDays(endDay, 1, { in: inTimeZone }).getTime()),
  }
}

export default partyWindow
