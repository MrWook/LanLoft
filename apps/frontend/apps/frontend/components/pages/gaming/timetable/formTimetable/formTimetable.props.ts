/* istanbul ignore file */
export interface TimetableEvent {
  id: number
  start: Date
  end: Date
  title: string
  content: string
  deletable?: boolean
  editable?: boolean
  color?: string
  timed: boolean
}
