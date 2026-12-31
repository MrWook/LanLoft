import type {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type {
  SeatingOccupant,
  SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'

// A plan as the page draws it and the editor changes it. Every element and seat has a key, also a new one that has no
// id yet, so the drawing and the selection can tell them apart
export interface DraftSeat {
  id?: number
  key: string
  side: SeatingSide
  position: number
  label: string
  occupant: SeatingOccupant | null
}

// the name the attendees know each other by, the username for whoever set no nickname
export const occupantName = (occupant: SeatingOccupant) =>
  occupant.nickname ?? occupant.username

export interface DraftElement {
  id?: number
  key: string
  kind: SeatingElementKind
  label: string
  x: number
  y: number
  widthCm: number
  depthCm: number
  seats: DraftSeat[]
}

export interface DraftPlan {
  name: string
  widthCm: number
  depthCm: number
  elements: DraftElement[]
}

export function toDraft(plan: SeatingPlanEntry): DraftPlan {
  return {
    name: plan.name,
    widthCm: plan.widthCm,
    depthCm: plan.depthCm,
    elements: plan.elements.map(({ seats, ...element }) => ({
      ...element,
      key: `e${element.id}`,
      seats: seats.map((seat) => ({ ...seat, key: `s${seat.id}` })),
    })),
  }
}

let keyCount = 0

// The key of a new element or seat, which never looks like the key of a stored one
export function newKey(prefix: 'e' | 's'): string {
  keyCount += 1
  return `${prefix}-new-${keyCount}`
}
