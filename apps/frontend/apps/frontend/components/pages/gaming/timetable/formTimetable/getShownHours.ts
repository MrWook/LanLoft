import { getHours, getMinutes, getSeconds, isSameDay } from 'date-fns'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'

export interface ShownHours {
  // the hour of the day the calendar starts with
  first: number
  // the number of hours shown from there
  count: number
}

const fullDay: ShownHours = { first: 0, count: 24 }

// The hours from the earliest start to the latest end of the events, so that
// the calendar leaves out the empty hours of the night. The whole day without
// events, or when an event runs past midnight and needs the hours on both sides of it.
export default function getShownHours(
  events: Pick<TimetableEvent, 'start' | 'end'>[],
): ShownHours {
  const runsPastMidnight = events.some(({ start, end }) => {
    return !isSameDay(start, end)
  })
  if (events.length === 0 || runsPastMidnight) {
    return fullDay
  }
  const first = Math.min(...events.map(({ start }) => getHours(start)))
  const last = Math.max(
    ...events.map(({ end }) => {
      // the hour an event ends in is shown up to its end
      const endsWithinHour = getMinutes(end) > 0 || getSeconds(end) > 0
      return getHours(end) + (endsWithinHour ? 1 : 0)
    }),
  )
  return { first, count: Math.max(last - first, 1) }
}
