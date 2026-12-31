import { isAfter, isBefore } from 'date-fns'
import { getTournamentDrawnEnd } from '~/utils/timetableNowNext'
import type {
  TimetableEntry,
  TimetableTournamentProgress,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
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

interface TournamentState {
  checkInOpen: boolean
  progress: TimetableTournamentProgress
}

// A tournament the organizers started is now and one they finished is past, whatever its start, as they may do
// either early. Before that it is now while its check-in is open, even before its start, as the players have to
// check in then, and otherwise it goes by the half hour it is drawn with.
const getEventStatus = (
  start: Date,
  end: Date,
  tournament: TournamentState | null,
  now: Date,
): TimetableEventStatus => {
  if (tournament?.progress === 'running' || tournament?.checkInOpen) {
    return 'running'
  }
  if (tournament?.progress === 'done') {
    return 'past'
  }
  return getTimetableEventStatus(start, end, now)
}

// The entry or tournament of the api as now or next: now while it runs or, for a tournament,
// while its check-in is open
export const getTimetableEntryStatus = (
  entry: TimetableEntry,
  now: Date,
): TimetableEventStatus => {
  const start = new Date(entry.start)
  switch (entry.kind) {
    case 'entry':
      return getTimetableEventStatus(start, new Date(entry.end), now)
    case 'tournament':
      return getEventStatus(start, getTournamentDrawnEnd(start), entry, now)
    default: {
      const exhaustive: never = entry
      throw new Error(`Unhandled entry ${JSON.stringify(exhaustive)}`)
    }
  }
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
  const status = getEventStatus(
    event.start,
    event.end,
    event.kind === 'tournament' ? event : null,
    now,
  )
  return {
    ...event,
    color: timetableEventColors[status],
    status,
  }
}

// An entry or a tournament of the api as the timetable shows it, with its status as of now.
// A tournament is edited on its own page, never in the timetable.
const toTimetableEvent = (
  entry: TimetableEntry,
  { editable, deletable }: Permissions,
  now = new Date(),
): TimetableEvent => {
  const start = new Date(entry.start)
  const status = getTimetableEntryStatus(entry, now)
  const shown = {
    start,
    title: entry.title,
    color: timetableEventColors[status],
    status,
    timed: true,
  }
  switch (entry.kind) {
    case 'entry':
      return {
        ...shown,
        kind: 'entry',
        key: `entry-${String(entry.id)}`,
        id: entry.id,
        end: new Date(entry.end),
        content: entry.details,
        deletable,
        editable,
      }
    case 'tournament':
      return {
        ...shown,
        kind: 'tournament',
        key: `tournament-${String(entry.tournamentId)}`,
        tournamentId: entry.tournamentId,
        end: getTournamentDrawnEnd(start),
        checkInOpen: entry.checkInOpen,
        progress: entry.progress,
        gameName: entry.gameName,
        deletable: false,
        editable: false,
      }
    default: {
      const exhaustive: never = entry
      throw new Error(`Unhandled entry ${JSON.stringify(exhaustive)}`)
    }
  }
}

export default toTimetableEvent
