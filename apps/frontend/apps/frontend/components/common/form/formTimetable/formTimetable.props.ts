/* istanbul ignore file */
export interface TimetableEvent {
  id: number
  start: Date
  end: Date
  title: string
  content: string
  deletable?: boolean
  editable?: boolean
  class?: string
}

export interface ModelEdit {
  id: number
  title: string
  details: string
  start: string
  end: string
}
