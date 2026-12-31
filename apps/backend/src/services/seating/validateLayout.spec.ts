import { describe, expect, it } from 'vitest'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type {
  LayoutElement,
  LayoutSeat,
} from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'
import validateLayout from './validateLayout'

const hall = { widthCm: 1200, depthCm: 1960 }

const table = (overrides: Partial<LayoutElement> = {}): LayoutElement => ({
  kind: SeatingElementKind.TABLE,
  label: '',
  x: 100,
  y: 200,
  widthCm: 80,
  depthCm: 180,
  seats: [
    { side: SeatingSide.LEFT, position: 0, label: '1' },
    { side: SeatingSide.LEFT, position: 1, label: '2' },
  ],
  ...overrides,
})

const seats = (
  side: SeatingSide,
  count: number,
  prefix: string,
): LayoutSeat[] =>
  Array.from({ length: count }, (_, position) => ({
    side,
    position,
    label: `${prefix}${position}`,
  }))

describe('validateLayout', () => {
  it('accepts a table inside the hall', () => {
    expect(validateLayout(hall, [table()])).toBe(true)
  })

  it('accepts an empty plan', () => {
    expect(validateLayout(hall, [])).toBe(true)
  })

  it('accepts a labelled area without seats', () => {
    expect(
      validateLayout(hall, [
        table({ kind: SeatingElementKind.AREA, label: 'Bühne', seats: [] }),
      ]),
    ).toBe(true)
  })

  it('accepts a table touching the right and the bottom edge of the hall', () => {
    expect(validateLayout(hall, [table({ x: 1120, y: 1780 })])).toBe(true)
  })

  it('refuses an element sticking out on the right', () => {
    expect(validateLayout(hall, [table({ x: 1150 })])).toBe(false)
  })

  it('refuses an element sticking out at the bottom', () => {
    expect(validateLayout(hall, [table({ y: 1900 })])).toBe(false)
  })

  it('refuses an area with a seat', () => {
    expect(
      validateLayout(hall, [table({ kind: SeatingElementKind.AREA })]),
    ).toBe(false)
  })

  it('refuses a wall with a seat', () => {
    expect(
      validateLayout(hall, [table({ kind: SeatingElementKind.WALL })]),
    ).toBe(false)
  })

  it('refuses two seats on one side at the same position', () => {
    expect(
      validateLayout(hall, [
        table({
          seats: [
            { side: SeatingSide.LEFT, position: 0, label: '1' },
            { side: SeatingSide.LEFT, position: 0, label: '2' },
          ],
        }),
      ]),
    ).toBe(false)
  })

  it('refuses positions with a gap on one side', () => {
    expect(
      validateLayout(hall, [
        table({
          seats: [
            { side: SeatingSide.LEFT, position: 0, label: '1' },
            { side: SeatingSide.LEFT, position: 2, label: '2' },
          ],
        }),
      ]),
    ).toBe(false)
  })

  it('refuses seat labels that differ only in case and surrounding spaces, across tables', () => {
    expect(
      validateLayout(hall, [
        table({
          seats: [{ side: SeatingSide.LEFT, position: 0, label: 'A1' }],
        }),
        table({
          x: 400,
          seats: [{ side: SeatingSide.LEFT, position: 0, label: ' a1 ' }],
        }),
      ]),
    ).toBe(false)
  })

  it('refuses two elements with the same id', () => {
    expect(
      validateLayout(hall, [
        table({ id: 3, seats: [] }),
        table({ id: 3, x: 400, seats: [] }),
      ]),
    ).toBe(false)
  })

  it('refuses two seats with the same id', () => {
    expect(
      validateLayout(hall, [
        table({
          seats: [
            { id: 4, side: SeatingSide.LEFT, position: 0, label: '1' },
            { id: 4, side: SeatingSide.LEFT, position: 1, label: '2' },
          ],
        }),
      ]),
    ).toBe(false)
  })

  it('refuses 21 seats on one side', () => {
    expect(
      validateLayout(hall, [
        table({ seats: seats(SeatingSide.LEFT, 21, 'L') }),
      ]),
    ).toBe(false)
  })

  it('accepts 20 seats on one side', () => {
    expect(
      validateLayout(hall, [
        table({ seats: seats(SeatingSide.LEFT, 20, 'L') }),
      ]),
    ).toBe(true)
  })
})
