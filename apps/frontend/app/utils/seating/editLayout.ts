import {
  SEATING_ELEMENT_MIN_CM,
  SEATING_GRID_CM,
  SEATING_MAX_SEATS_PER_SIDE,
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { SeatingPlanEntry } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import type { EditSeatingPlanBodySchema } from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'
import {
  type DraftElement,
  type DraftPlan,
  type DraftSeat,
  newKey,
} from './draft'
import { seatCountsBySide } from './geometry'

// The editor's operations. Each returns a new plan and leaves the one it is given as it is, so the editor can tell
// whether anything changed and cancel by keeping the old one.

interface Size {
  widthCm: number
  depthCm: number
}

interface Box {
  x: number
  y: number
  widthCm: number
  depthCm: number
}

const snap = (value: number) =>
  Math.round(value / SEATING_GRID_CM) * SEATING_GRID_CM

// Like snap, but a value halfway between two grid lines goes to the one nearer the previous value. A 90° turn of an
// element on the grid lands halfway when its sides differ by an odd number of grid steps, and the next turn then
// snaps back to where it was, so four turns give back the original.
const snapToward = (value: number, previous: number) => {
  const steps = value / SEATING_GRID_CM
  if (steps % 1 !== 0.5) {
    return snap(value)
  }
  const lower = Math.floor(steps) * SEATING_GRID_CM
  const upper = lower + SEATING_GRID_CM
  return Math.abs(previous - lower) <= Math.abs(previous - upper)
    ? lower
    : upper
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

// keeps a box inside the hall, moving it as little as possible
const clampInto = (plan: Size, box: Box) => ({
  x: clamp(box.x, 0, Math.max(plan.widthCm - box.widthCm, 0)),
  y: clamp(box.y, 0, Math.max(plan.depthCm - box.depthCm, 0)),
})

const boundingBox = (elements: Box[]): Box => {
  const left = Math.min(...elements.map((element) => element.x))
  const top = Math.min(...elements.map((element) => element.y))
  const right = Math.max(
    ...elements.map((element) => element.x + element.widthCm),
  )
  const bottom = Math.max(
    ...elements.map((element) => element.y + element.depthCm),
  )
  return { x: left, y: top, widthCm: right - left, depthCm: bottom - top }
}

const mapElement = (
  plan: DraftPlan,
  key: string,
  change: (element: DraftElement) => DraftElement,
): DraftPlan => ({
  ...plan,
  elements: plan.elements.map((element) =>
    element.key === key ? change(element) : element,
  ),
})

const selectionOf = (plan: DraftPlan, keys: string[]) =>
  plan.elements.filter((element) => keys.includes(element.key))

// Places a new element at the center of the hall, on the grid
export function addElement(
  plan: DraftPlan,
  kind: SeatingElementKind,
  size: Size,
  label = '',
): { plan: DraftPlan; key: string } {
  const key = newKey('e')
  const position = clampInto(plan, {
    x: snap((plan.widthCm - size.widthCm) / 2),
    y: snap((plan.depthCm - size.depthCm) / 2),
    ...size,
  })
  return {
    plan: {
      ...plan,
      elements: [
        ...plan.elements,
        { key, kind, label, ...position, ...size, seats: [] },
      ],
    },
    key,
  }
}

// Moves the selection as one block: the block's top-left corner lands on the grid, and the whole block stops at the
// edge of the hall
export function moveElements(
  plan: DraftPlan,
  keys: string[],
  dx: number,
  dy: number,
): DraftPlan {
  const selection = selectionOf(plan, keys)
  if (!selection.length) {
    return plan
  }
  const block = boundingBox(selection)
  const target = clampInto(plan, {
    ...block,
    x: snap(block.x + dx),
    y: snap(block.y + dy),
  })
  const shiftX = target.x - block.x
  const shiftY = target.y - block.y
  if (shiftX === 0 && shiftY === 0) {
    return plan
  }

  return {
    ...plan,
    elements: plan.elements.map((element) =>
      keys.includes(element.key)
        ? { ...element, x: element.x + shiftX, y: element.y + shiftY }
        : element,
    ),
  }
}

// A size the hall holds, the element moved back inside if it grew over the edge
export function resizeElement(
  plan: DraftPlan,
  key: string,
  size: Size,
): DraftPlan {
  return mapElement(plan, key, (element) => {
    const resized = {
      ...element,
      widthCm: clamp(
        Math.round(size.widthCm),
        SEATING_ELEMENT_MIN_CM,
        plan.widthCm,
      ),
      depthCm: clamp(
        Math.round(size.depthCm),
        SEATING_ELEMENT_MIN_CM,
        plan.depthCm,
      ),
    }
    return { ...resized, ...clampInto(plan, resized) }
  })
}

// Clockwise, a seat's side turns into the next one. On top and bottom the positions count from left to right, on left
// and right from top to bottom, so turning from right to bottom and from left to top reverses them.
const turnSeat = (
  seat: DraftSeat,
  counts: Record<SeatingSide, number>,
): DraftSeat => {
  const reversed = counts[seat.side] - 1 - seat.position
  switch (seat.side) {
    case SeatingSide.TOP:
      return { ...seat, side: SeatingSide.RIGHT }
    case SeatingSide.RIGHT:
      return { ...seat, side: SeatingSide.BOTTOM, position: reversed }
    case SeatingSide.BOTTOM:
      return { ...seat, side: SeatingSide.LEFT }
    case SeatingSide.LEFT:
      return { ...seat, side: SeatingSide.TOP, position: reversed }
  }
}

// The server refuses a plan with an element outside the hall
export const isElementInHall = (plan: Size, element: Box): boolean =>
  element.x >= 0 &&
  element.y >= 0 &&
  element.x + element.widthCm <= plan.widthCm &&
  element.y + element.depthCm <= plan.depthCm

// A turn swaps width and depth, which clampInto can only move back into the hall when the turned size fits it
const fitsTurned = (plan: Size, element: Size) =>
  element.depthCm <= plan.widthCm && element.widthCm <= plan.depthCm

export const canRotateElement = (plan: DraftPlan, key: string): boolean => {
  const element = plan.elements.find((entry) => entry.key === key)
  return element !== undefined && fitsTurned(plan, element)
}

// Turns an element 90° clockwise about its center: width and depth swap, the seats move to the next side and keep
// their id, key, label and occupant. An element whose turned size doesn't fit the hall stays as it is, as a hall that
// would cut off an element keeps its size.
export function rotateElement(plan: DraftPlan, key: string): DraftPlan {
  if (!canRotateElement(plan, key)) {
    return plan
  }
  return mapElement(plan, key, (element) => {
    const centerX = element.x + element.widthCm / 2
    const centerY = element.y + element.depthCm / 2
    const turned = {
      ...element,
      widthCm: element.depthCm,
      depthCm: element.widthCm,
      x: snapToward(centerX - element.depthCm / 2, element.x),
      y: snapToward(centerY - element.widthCm / 2, element.y),
    }
    const counts = seatCountsBySide(element.seats)
    return {
      ...turned,
      ...clampInto(plan, turned),
      seats: element.seats.map((seat) => turnSeat(seat, counts)),
    }
  })
}

// Copies the selection next to it along its long side: below a block at least as deep as wide, else right of it. The
// copies are new elements with new seats, numbered on from the highest seat number.
export function duplicateElements(
  plan: DraftPlan,
  keys: string[],
): { plan: DraftPlan; keys: string[] } {
  const selection = selectionOf(plan, keys)
  if (!selection.length) {
    return { plan, keys: [] }
  }
  const block = boundingBox(selection)
  const isVertical = block.depthCm >= block.widthCm
  const target = clampInto(plan, {
    ...block,
    x: isVertical ? block.x : block.x + block.widthCm,
    y: isVertical ? block.y + block.depthCm : block.y,
  })
  const shiftX = target.x - block.x
  const shiftY = target.y - block.y

  let labelNumber = Number(nextSeatLabel(plan))
  const copies = selection.map((element): DraftElement => ({
    kind: element.kind,
    label: element.label,
    widthCm: element.widthCm,
    depthCm: element.depthCm,
    key: newKey('e'),
    x: element.x + shiftX,
    y: element.y + shiftY,
    seats: element.seats.map(({ side, position }) => {
      const label = String(labelNumber)
      labelNumber += 1
      return { key: newKey('s'), side, position, label, occupant: null }
    }),
  }))

  return {
    plan: { ...plan, elements: [...plan.elements, ...copies] },
    keys: copies.map((copy) => copy.key),
  }
}

export function removeElements(plan: DraftPlan, keys: string[]): DraftPlan {
  return {
    ...plan,
    elements: plan.elements.filter((element) => !keys.includes(element.key)),
  }
}

// Adds seats at the end of the side, numbered on from the highest seat number, or removes them from its end
export function setSeatCount(
  plan: DraftPlan,
  key: string,
  side: SeatingSide,
  count: number,
): DraftPlan {
  const wanted = clamp(Math.round(count), 0, SEATING_MAX_SEATS_PER_SIDE)
  let labelNumber = Number(nextSeatLabel(plan))

  return mapElement(plan, key, (element) => {
    const current = seatCountsBySide(element.seats)[side]
    const kept = element.seats.filter(
      (seat) => seat.side !== side || seat.position < wanted,
    )
    const added = Array.from(
      { length: Math.max(wanted - current, 0) },
      (_, index): DraftSeat => {
        const label = String(labelNumber)
        labelNumber += 1
        return {
          key: newKey('s'),
          side,
          position: current + index,
          label,
          occupant: null,
        }
      },
    )
    return { ...element, seats: [...kept, ...added] }
  })
}

export function renameSeat(
  plan: DraftPlan,
  seatKey: string,
  label: string,
): DraftPlan {
  return {
    ...plan,
    elements: plan.elements.map((element) =>
      element.seats.some((seat) => seat.key === seatKey)
        ? {
            ...element,
            seats: element.seats.map((seat) =>
              seat.key === seatKey ? { ...seat, label } : seat,
            ),
          }
        : element,
    ),
  }
}

// e.g. "Bühne" on an area
export function setElementLabel(
  plan: DraftPlan,
  key: string,
  label: string,
): DraftPlan {
  return mapElement(plan, key, (element) => ({ ...element, label }))
}

// One more than the highest label that is a plain number
export function nextSeatLabel(plan: DraftPlan): string {
  const numbers = plan.elements
    .flatMap((element) => element.seats)
    .map((seat) => seat.label.trim())
    .filter((label) => /^\d+$/.test(label))
    .map(Number)
  return String(Math.max(0, ...numbers) + 1)
}

const normalizeLabel = (label: string) => label.trim().toLocaleLowerCase()

// Labels are unique per plan, ignoring case and surrounding spaces, as the server checks them
export function isSeatLabelTaken(
  plan: DraftPlan,
  label: string,
  exceptSeatKey: string,
): boolean {
  return plan.elements.some((element) =>
    element.seats.some(
      (seat) =>
        seat.key !== exceptSeatKey &&
        normalizeLabel(seat.label) === normalizeLabel(label),
    ),
  )
}

// The new size of the hall, null when an element wouldn't fit in it
export function resizeHall(plan: DraftPlan, size: Size): DraftPlan | null {
  const fits = plan.elements.every((element) => isElementInHall(size, element))
  return fits ? { ...plan, ...size } : null
}

// The sizes of the tables in the plan, the larger side first, so 80 × 180 and 180 × 80 are one
export function tableSizePresets(plan: DraftPlan): Size[] {
  const presets: Size[] = []
  for (const element of plan.elements) {
    if (element.kind !== SeatingElementKind.TABLE) {
      continue
    }
    const size = {
      widthCm: Math.max(element.widthCm, element.depthCm),
      depthCm: Math.min(element.widthCm, element.depthCm),
    }
    if (
      !presets.some(
        (preset) =>
          preset.widthCm === size.widthCm && preset.depthCm === size.depthCm,
      )
    ) {
      presets.push(size)
    }
  }
  return presets
}

// The stored seats someone sits on that the plan no longer has, whose occupants a save would unseat
export function removedOccupiedSeats(
  saved: SeatingPlanEntry,
  plan: DraftPlan,
): { seatId: number; userId: number; username: string; label: string }[] {
  const keptSeatIds = new Set(
    plan.elements.flatMap((element) =>
      element.seats.flatMap((seat) => (seat.id === undefined ? [] : [seat.id])),
    ),
  )
  return saved.elements.flatMap((element) =>
    element.seats.flatMap((seat) =>
      seat.occupant && !keptSeatIds.has(seat.id)
        ? [
            {
              seatId: seat.id,
              userId: seat.occupant.id,
              username: seat.occupant.username,
              label: seat.label,
            },
          ]
        : [],
    ),
  )
}

// What the save route takes: the stored rows with their ids, the new ones without, and the occupants the admin agreed
// to unseat. The version comes from the stored plan, not from the draft.
export function toEditBody(
  plan: DraftPlan,
  confirmedRemovals: { seatId: number; userId: number }[],
): Omit<EditSeatingPlanBodySchema, 'version'> {
  return {
    name: plan.name.trim(),
    widthCm: plan.widthCm,
    depthCm: plan.depthCm,
    elements: plan.elements.map((element) => ({
      ...(element.id === undefined ? {} : { id: element.id }),
      kind: element.kind,
      label: element.label.trim(),
      x: element.x,
      y: element.y,
      widthCm: element.widthCm,
      depthCm: element.depthCm,
      seats: element.seats.map((seat) => ({
        ...(seat.id === undefined ? {} : { id: seat.id }),
        side: seat.side,
        position: seat.position,
        label: seat.label.trim(),
      })),
    })),
    confirmedRemovals,
  }
}
