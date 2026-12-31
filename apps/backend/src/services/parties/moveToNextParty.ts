import { tz } from '@date-fns/tz'
import { addDays, differenceInCalendarDays, parseISO } from 'date-fns'

export interface PartyMove {
  readonly days: number
  readonly timeZone: string
}

// The calendar days between the starts of the two parties, read in the time zone of the party, so a day of the change
// of the clocks still counts as one day.
export const partyMove = (
  oldStart: string,
  newStart: string,
  timeZone: string,
): PartyMove => {
  const inTimeZone = tz(timeZone)
  // Only the date part, as archiveParty reads the settings.
  const from = parseISO(oldStart.slice(0, 10), { in: inTimeZone })
  const to = parseISO(newStart.slice(0, 10), { in: inTimeZone })

  return {
    days: differenceInCalendarDays(to, from, { in: inTimeZone }),
    timeZone,
  }
}

// Moves a time by the calendar days of the move in its time zone, so 18:00 stays 18:00 across a change of the clocks.
// Returns a plain Date, so the zone of the calculation doesn't travel on.
export const moveToNextParty = (date: Date, move: PartyMove): Date => {
  const inTimeZone = tz(move.timeZone)

  return new Date(addDays(date, move.days, { in: inTimeZone }).getTime())
}
