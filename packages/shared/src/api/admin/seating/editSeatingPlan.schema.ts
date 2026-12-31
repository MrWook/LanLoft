import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  SEATING_ELEMENT_LABEL_MAX_LENGTH,
  SEATING_ELEMENT_MIN_CM,
  SEATING_HALL_MAX_CM,
  SEATING_HALL_MIN_CM,
  SEATING_MAX_ELEMENTS,
  SEATING_MAX_SEATS_PER_SIDE,
  SEATING_PLAN_NAME_MAX_LENGTH,
  SEATING_SEAT_LABEL_MAX_LENGTH,
  SeatingElementKind,
  SeatingSide,
} from '../../general/seating/seatingTypes'

const elementLengthTypebox = Type.Integer({
  minimum: SEATING_ELEMENT_MIN_CM,
  maximum: SEATING_HALL_MAX_CM,
})

const hallLengthTypebox = Type.Integer({
  minimum: SEATING_HALL_MIN_CM,
  maximum: SEATING_HALL_MAX_CM,
})

// At least one character that is not whitespace
export const seatingPlanNameTypebox = Type.String({
  minLength: 1,
  maxLength: SEATING_PLAN_NAME_MAX_LENGTH,
  pattern: '\\S',
})

// An existing seat or element is sent with its id, a new one without
export const layoutSeatTypebox = Type.Object({
  id: Type.Optional(Type.Integer({ minimum: 1 })),
  side: Type.Enum(SeatingSide),
  position: Type.Integer({
    minimum: 0,
    maximum: SEATING_MAX_SEATS_PER_SIDE - 1,
  }),
  label: Type.String({
    minLength: 1,
    maxLength: SEATING_SEAT_LABEL_MAX_LENGTH,
    pattern: '\\S',
  }),
})
export type LayoutSeat = Static<typeof layoutSeatTypebox>

export const layoutElementTypebox = Type.Object({
  id: Type.Optional(Type.Integer({ minimum: 1 })),
  kind: Type.Enum(SeatingElementKind),
  label: Type.String({ maxLength: SEATING_ELEMENT_LABEL_MAX_LENGTH }),
  x: Type.Integer({ minimum: 0 }),
  y: Type.Integer({ minimum: 0 }),
  widthCm: elementLengthTypebox,
  depthCm: elementLengthTypebox,
  seats: Type.Array(layoutSeatTypebox, {
    maxItems: SEATING_MAX_SEATS_PER_SIDE * 4,
  }),
})
export type LayoutElement = Static<typeof layoutElementTypebox>

// A plan holds at most this many seats, so no save can have more occupants to unseat
export const SEATING_MAX_CONFIRMED_REMOVALS =
  SEATING_MAX_ELEMENTS * SEATING_MAX_SEATS_PER_SIDE * 4

// The whole plan at once. confirmedRemovals names the occupants the admin agreed to unseat, a removed seat with anyone
// else on it refuses the save. version is the one the editor loaded, a save that came in meanwhile refuses this one.
export const editSeatingPlanBodySchema = Type.Object({
  version: Type.Integer({ minimum: 0 }),
  name: seatingPlanNameTypebox,
  widthCm: hallLengthTypebox,
  depthCm: hallLengthTypebox,
  elements: Type.Array(layoutElementTypebox, {
    maxItems: SEATING_MAX_ELEMENTS,
  }),
  confirmedRemovals: Type.Array(
    Type.Object({
      seatId: Type.Integer({ minimum: 1 }),
      userId: Type.Integer({ minimum: 1 }),
    }),
    { maxItems: SEATING_MAX_CONFIRMED_REMOVALS },
  ),
})
export type EditSeatingPlanBodySchema = Static<typeof editSeatingPlanBodySchema>
