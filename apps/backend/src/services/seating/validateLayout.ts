import {
  SEATING_MAX_SEATS_PER_SIDE,
  SeatingElementKind,
  type SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { LayoutElement } from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'

const isInsideHall = (
  hall: { widthCm: number; depthCm: number },
  element: LayoutElement,
): boolean =>
  element.x >= 0 &&
  element.y >= 0 &&
  element.x + element.widthCm <= hall.widthCm &&
  element.y + element.depthCm <= hall.depthCm

// The positions of a side count 0, 1, 2 … without a gap or a repeat
const hasContiguousSides = (element: LayoutElement): boolean => {
  const positionsBySide = new Map<SeatingSide, number[]>()
  for (const seat of element.seats) {
    positionsBySide.set(seat.side, [
      ...(positionsBySide.get(seat.side) ?? []),
      seat.position,
    ])
  }

  return [...positionsBySide.values()].every(
    (positions) =>
      positions.length <= SEATING_MAX_SEATS_PER_SIDE &&
      [...positions]
        .sort((a, b) => a - b)
        .every((position, index) => position === index),
  )
}

const hasNoDuplicates = (values: (string | number)[]): boolean =>
  new Set(values).size === values.length

// What the database can't keep unique, since a save rewrites seats in place: the positions per side, the seat labels
// per plan (trimmed, ignoring case) and the ids sent along
const validateLayout = (
  hall: { widthCm: number; depthCm: number },
  elements: LayoutElement[],
): boolean => {
  const seats = elements.flatMap((element) => element.seats)

  return (
    elements.every(
      (element) =>
        isInsideHall(hall, element) &&
        (element.kind === SeatingElementKind.TABLE ||
          element.seats.length === 0) &&
        hasContiguousSides(element),
    ) &&
    hasNoDuplicates(
      seats.map((seat) => seat.label.trim().toLocaleLowerCase()),
    ) &&
    hasNoDuplicates(
      elements.flatMap((element) =>
        element.id === undefined ? [] : [element.id],
      ),
    ) &&
    hasNoDuplicates(
      seats.flatMap((seat) => (seat.id === undefined ? [] : [seat.id])),
    )
  )
}

export default validateLayout
