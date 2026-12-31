import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import { toWallClock } from '~/utils/wallClock'

export interface ShownHours {
  // the hour of the day the calendar starts with
  first: number
  // the number of hours shown from there
  count: number
}

const fullDay: ShownHours = { first: 0, count: 24 }

// The hours from the earliest start to the latest end of the events in the zone of the party, the one the calendar
// shows, so that it leaves out the empty hours of the night. The whole day without events, or when an event runs past
// midnight and needs the hours on both sides of it.
export default function getShownHours(
  events: readonly Pick<TimetableEvent, 'start' | 'end'>[],
  timeZone: string,
): ShownHours {
  const shown = events.map(({ start, end }) => ({
    start: toWallClock(start, timeZone),
    end: toWallClock(end, timeZone),
    // the wall clock has no seconds
    hasSecondsAtEnd: end.getUTCSeconds() > 0,
  }))
  const runsPastMidnight = shown.some(
    ({ start, end }) => start.slice(0, 10) !== end.slice(0, 10),
  )
  if (shown.length === 0 || runsPastMidnight) {
    return fullDay
  }
  const hourOf = (wallClock: string) => Number(wallClock.slice(11, 13))
  const first = Math.min(...shown.map(({ start }) => hourOf(start)))
  const last = Math.max(
    ...shown.map(({ end, hasSecondsAtEnd }) => {
      // the hour an event ends in is shown up to its end
      const endsWithinHour = end.slice(14, 16) !== '00' || hasSecondsAtEnd
      return hourOf(end) + (endsWithinHour ? 1 : 0)
    }),
  )
  return { first, count: Math.max(last - first, 1) }
}
