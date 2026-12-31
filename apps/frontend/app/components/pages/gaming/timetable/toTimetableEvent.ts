import { isAfter, isBefore } from 'date-fns'
import type { TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import timetableEventColors, {
  type TimetableEventStatus,
} from '~/components/pages/gaming/timetable/timetableEventColors'

export const getTimetableEventStatus = (
  start: Date,
  end: Date,
  now = new Date(),
): TimetableEventStatus => {
  if (isAfter(now, end)) {
    return 'past'
  }
  if (isAfter(now, start) && isBefore(now, end)) {
    return 'running'
  }
  return 'upcoming'
}

interface Permissions {
  editable: boolean
  deletable: boolean
}

// The event with its status as of the given time, e.g. running once an upcoming event started
export const withTimetableEventStatus = (
  event: TimetableEvent,
  now: Date,
): TimetableEvent => {
  const status = getTimetableEventStatus(event.start, event.end, now)
  return {
    ...event,
    color: timetableEventColors[status],
    status,
  }
}

// An entry of the api as the timetable shows it, with its status as of now
const toTimetableEvent = (
  entry: TimetableEntry,
  { editable, deletable }: Permissions,
  now = new Date(),
): TimetableEvent => {
  const start = new Date(entry.start)
  const end = new Date(entry.end)
  const status = getTimetableEventStatus(start, end, now)
  return {
    id: entry.id,
    start,
    end,
    title: entry.title,
    content: entry.details ?? '',
    deletable,
    editable,
    color: timetableEventColors[status],
    status,
    timed: true,
  }
}

export default toTimetableEvent
