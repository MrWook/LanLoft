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
  color?: string
  status?: TimetableEventStatus
  timed: boolean
}
