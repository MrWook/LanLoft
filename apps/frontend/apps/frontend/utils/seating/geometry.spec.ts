import { describe, expect, it } from 'vitest'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import { planBounds, seatCenter, seatCountsBySide } from './geometry'

const table = { x: 100, y: 200, widthCm: 80, depthCm: 180 }

describe('seatCenter', () => {
  it('should space the seats of the left side evenly along it, just outside the table', () => {
    expect(seatCenter(table, SeatingSide.LEFT, 0, 2)).toEqual({
      x: 100 - 5 - 25,
      y: 200 + 45,
    })
    expect(seatCenter(table, SeatingSide.LEFT, 1, 2)).toEqual({
      x: 100 - 5 - 25,
      y: 200 + 135,
    })
  })

  it('should center a single seat on the top side above the table', () => {
    expect(seatCenter(table, SeatingSide.TOP, 0, 1)).toEqual({
      x: 140,
      y: 200 - 5 - 25,
    })
  })

  it('should put the seats of the right side right of the table', () => {
    expect(seatCenter(table, SeatingSide.RIGHT, 0, 1)).toEqual({
      x: 180 + 5 + 25,
      y: 290,
    })
  })

  it('should put the seats of the bottom side below the table', () => {
    expect(seatCenter(table, SeatingSide.BOTTOM, 0, 1)).toEqual({
      x: 140,
      y: 380 + 5 + 25,
    })
  })
})

describe('seatCountsBySide', () => {
  it('should count the seats of every side', () => {
    expect(
      seatCountsBySide([
        { side: SeatingSide.LEFT },
        { side: SeatingSide.LEFT },
        { side: SeatingSide.BOTTOM },
      ]),
    ).toEqual({
      [SeatingSide.TOP]: 0,
      [SeatingSide.RIGHT]: 0,
      [SeatingSide.BOTTOM]: 1,
      [SeatingSide.LEFT]: 2,
    })
  })
})

describe('planBounds', () => {
  it('should cover the hall and the chairs sticking out of it', () => {
    expect(planBounds({ widthCm: 1200, depthCm: 1960 })).toEqual({
      x: -55,
      y: -55,
      width: 1310,
      height: 2070,
    })
  })
})
