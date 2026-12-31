import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import type { DraftElement, DraftPlan, DraftSeat } from './draft'

// A chair is drawn as a square just outside its table's edge
export const CHAIR_SIZE_CM = 50
export const CHAIR_GAP_CM = 5

const CHAIR_OFFSET_CM = CHAIR_GAP_CM + CHAIR_SIZE_CM / 2

// The center of a seat: spaced evenly along its side of the table, just outside it. On top and bottom the positions
// count from left to right, on left and right from top to bottom
export function seatCenter(
  element: Pick<DraftElement, 'x' | 'y' | 'widthCm' | 'depthCm'>,
  side: SeatingSide,
  position: number,
  countOnSide: number,
): { x: number; y: number } {
  const along = (length: number) => (length * (position + 0.5)) / countOnSide

  switch (side) {
    case SeatingSide.TOP:
      return {
        x: element.x + along(element.widthCm),
        y: element.y - CHAIR_OFFSET_CM,
      }
    case SeatingSide.BOTTOM:
      return {
        x: element.x + along(element.widthCm),
        y: element.y + element.depthCm + CHAIR_OFFSET_CM,
      }
    case SeatingSide.LEFT:
      return {
        x: element.x - CHAIR_OFFSET_CM,
        y: element.y + along(element.depthCm),
      }
    case SeatingSide.RIGHT:
      return {
        x: element.x + element.widthCm + CHAIR_OFFSET_CM,
        y: element.y + along(element.depthCm),
      }
  }
}

export function seatCountsBySide(
  seats: Pick<DraftSeat, 'side'>[],
): Record<SeatingSide, number> {
  const counts: Record<SeatingSide, number> = {
    [SeatingSide.TOP]: 0,
    [SeatingSide.RIGHT]: 0,
    [SeatingSide.BOTTOM]: 0,
    [SeatingSide.LEFT]: 0,
  }
  for (const seat of seats) {
    counts[seat.side] += 1
  }
  return counts
}

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

// What a drawing of the plan covers: the hall and the chairs sticking out of it by their size and gap
export function planBounds(
  plan: Pick<DraftPlan, 'widthCm' | 'depthCm'>,
): Bounds {
  const margin = CHAIR_SIZE_CM + CHAIR_GAP_CM
  return {
    x: -margin,
    y: -margin,
    width: plan.widthCm + 2 * margin,
    height: plan.depthCm + 2 * margin,
  }
}
