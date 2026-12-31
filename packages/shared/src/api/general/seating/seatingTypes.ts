export enum SeatingElementKind {
  TABLE = 'table',
  AREA = 'area',
  WALL = 'wall',
}

// The side of the hall a seat faces. On top and bottom its position counts from left to right, on left and right
// from top to bottom
export enum SeatingSide {
  TOP = 'top',
  RIGHT = 'right',
  BOTTOM = 'bottom',
  LEFT = 'left',
}

// Every length is an integer in centimeters, the editor snaps to this grid
export const SEATING_GRID_CM = 10

// The lengths of the varchar(191) column seatingPlans.name, the varchar(64) seatingElements.label and the varchar(16)
// seatingSeats.label
export const SEATING_PLAN_NAME_MAX_LENGTH = 191
export const SEATING_ELEMENT_LABEL_MAX_LENGTH = 64
export const SEATING_SEAT_LABEL_MAX_LENGTH = 16

export const SEATING_HALL_MIN_CM = 100
export const SEATING_HALL_MAX_CM = 50_000
export const SEATING_ELEMENT_MIN_CM = 10
export const SEATING_MAX_SEATS_PER_SIDE = 20
export const SEATING_MAX_ELEMENTS = 1000
