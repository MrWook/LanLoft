/* istanbul ignore file */
import type { TimetableEventStatus } from '~/components/pages/gaming/timetable/timetableEventColors'

export interface TimetableEvent {
  id: number
  start: Date
  end: Date
  title: string
  content: string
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
