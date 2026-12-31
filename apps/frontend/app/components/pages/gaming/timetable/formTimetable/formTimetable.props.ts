/* istanbul ignore file */
import type { TimetableTournamentProgress } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { TimetableEventStatus } from '~/components/pages/gaming/timetable/timetableEventColors'

interface TimetableEventBase {
  // unique across the kinds, an entry and a tournament can share their id
  key: string
  start: Date
  // a tournament has no end, it is drawn for TOURNAMENT_DRAWN_MINUTES (utils/timetableNowNext) from its start
  end: Date
  title: string
  deletable?: boolean
  editable?: boolean
  // the bell: the user may set reminders and the event is not over yet
  remindable?: boolean
  reminded?: boolean
  // the event that the global search pointed to, for a few seconds
  highlighted?: boolean
  color?: string
  status?: TimetableEventStatus
  timed: boolean
}

export interface TimetableEntryEvent extends TimetableEventBase {
  kind: 'entry'
  id: number
  content: string
}

export interface TimetableTournamentEvent extends TimetableEventBase {
  kind: 'tournament'
  tournamentId: number
  checkInOpen: boolean
  progress: TimetableTournamentProgress
  gameName: string | null
}

export type TimetableEvent = TimetableEntryEvent | TimetableTournamentEvent
