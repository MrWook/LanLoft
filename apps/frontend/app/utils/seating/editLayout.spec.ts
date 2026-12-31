import { describe, expect, it } from 'vitest'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { SeatingPlanEntry } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import type { DraftElement, DraftPlan, DraftSeat } from './draft'
import {
  addElement,
  canRotateElement,
  duplicateElements,
  isElementInHall,
  isSeatLabelTaken,
  moveElements,
  nextSeatLabel,
  removedOccupiedSeats,
  removeElements,
  renameSeat,
  resizeElement,
  resizeHall,
  rotateElement,
  setElementLabel,
  setSeatCount,
  tableSizePresets,
  toEditBody,
} from './editLayout'

const seat = (
  key: string,
  side: SeatingSide,
  position: number,
  label: string,
  extra: Partial<DraftSeat> = {},
): DraftSeat => ({ key, side, position, label, occupant: null, ...extra })

const table = (
  key: string,
  x: number,
  y: number,
  overrides: Partial<DraftElement> = {},
): DraftElement => ({
  key,
  kind: SeatingElementKind.TABLE,
  label: '',
  x,
  y,
  widthCm: 80,
  depthCm: 180,
  seats: [],
  ...overrides,
})

const planOf = (...elements: DraftElement[]): DraftPlan => ({
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  elements,
})

const elementOf = (plan: DraftPlan, key: string) => {
  const element = plan.elements.find((entry) => entry.key === key)
  if (!element) {
    throw new Error(`no element ${key}`)
  }
  return element
}

const positionOf = (plan: DraftPlan, key: string) => {
  const { x, y } = elementOf(plan, key)
  return { x, y }
}

describe('addElement', () => {
  it('should place a new table at the center of the hall, on the grid', () => {
    const plan = planOf()

    const { plan: changed, key } = addElement(plan, SeatingElementKind.TABLE, {
      widthCm: 75,
      depthCm: 140,
    })

    expect(elementOf(changed, key)).toEqual({
      key,
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 560,
      y: 910,
      widthCm: 75,
      depthCm: 140,
      seats: [],
    })
    expect(plan.elements).toEqual([])
  })

  it('should give an area its label', () => {
    const { plan, key } = addElement(
      planOf(),
      SeatingElementKind.AREA,
      { widthCm: 300, depthCm: 200 },
      'Bühne',
    )

    expect(elementOf(plan, key).label).toBe('Bühne')
  })
})

describe('moveElements', () => {
  it('should snap the moved table to the grid', () => {
    const plan = planOf(table('a', 100, 200))

    expect(positionOf(moveElements(plan, ['a'], 13, 26), 'a')).toEqual({
      x: 110,
      y: 230,
    })
    expect(positionOf(plan, 'a')).toEqual({ x: 100, y: 200 })
  })

  it('should stop a table at the edge of the hall', () => {
    const plan = planOf(table('a', 1100, 0))

    expect(positionOf(moveElements(plan, ['a'], 100, -50), 'a')).toEqual({
      x: 1120,
      y: 0,
    })
  })

  it('should move the selection as one block, stopping all of it at the edge', () => {
    const plan = planOf(table('a', 100, 200), table('b', 1100, 500))

    const moved = moveElements(plan, ['a', 'b'], 100, 0)

    expect(positionOf(moved, 'a')).toEqual({ x: 120, y: 200 })
    expect(positionOf(moved, 'b')).toEqual({ x: 1120, y: 500 })
  })

  it('should leave the elements outside the selection where they are', () => {
    const plan = planOf(table('a', 100, 200), table('b', 400, 200))

    expect(positionOf(moveElements(plan, ['a'], 50, 0), 'b')).toEqual({
      x: 400,
      y: 200,
    })
  })
})

describe('resizeElement', () => {
  it('should change the size of the element', () => {
    const plan = planOf(table('a', 100, 200))

    expect(
      elementOf(resizeElement(plan, 'a', { widthCm: 140, depthCm: 70 }), 'a'),
    ).toMatchObject({ x: 100, y: 200, widthCm: 140, depthCm: 70 })
  })

  it('should keep a grown element inside the hall', () => {
    const plan = planOf(table('a', 1100, 1800))

    expect(
      elementOf(resizeElement(plan, 'a', { widthCm: 200, depthCm: 3000 }), 'a'),
    ).toMatchObject({ x: 1000, y: 0, widthCm: 200, depthCm: 1960 })
  })
})

describe('rotateElement', () => {
  const withSeats = () =>
    planOf(
      table('a', 100, 200, {
        seats: [
          seat('sa', SeatingSide.LEFT, 0, 'a', {
            id: 5,
            occupant: {
              id: 9,
              username: 'anna',
              nickname: null,
              clanTag: null,
            },
          }),
          seat('sb', SeatingSide.LEFT, 1, 'b'),
        ],
      }),
    )

  it('should turn a table clockwise about its center, moving its seats to the next side', () => {
    const rotated = elementOf(rotateElement(withSeats(), 'a'), 'a')

    expect(rotated).toMatchObject({ x: 50, y: 250, widthCm: 180, depthCm: 80 })
    expect(rotated.seats).toEqual([
      seat('sa', SeatingSide.TOP, 1, 'a', {
        id: 5,
        occupant: { id: 9, username: 'anna', nickname: null, clanTag: null },
      }),
      seat('sb', SeatingSide.TOP, 0, 'b'),
    ])
  })

  it('should move the seats of every side to the next one', () => {
    const plan = planOf(
      table('a', 100, 200, {
        seats: [
          seat('t0', SeatingSide.TOP, 0, 't0'),
          seat('t1', SeatingSide.TOP, 1, 't1'),
          seat('r0', SeatingSide.RIGHT, 0, 'r0'),
          seat('r1', SeatingSide.RIGHT, 1, 'r1'),
          seat('b0', SeatingSide.BOTTOM, 0, 'b0'),
        ],
      }),
    )

    const sides = Object.fromEntries(
      elementOf(rotateElement(plan, 'a'), 'a').seats.map((entry) => [
        entry.key,
        [entry.side, entry.position],
      ]),
    )

    expect(sides).toEqual({
      t0: [SeatingSide.RIGHT, 0],
      t1: [SeatingSide.RIGHT, 1],
      r0: [SeatingSide.BOTTOM, 1],
      r1: [SeatingSide.BOTTOM, 0],
      b0: [SeatingSide.LEFT, 0],
    })
  })

  it('should give back the original after four turns', () => {
    const plan = withSeats()

    let rotated = plan
    for (let turn = 0; turn < 4; turn += 1) {
      rotated = rotateElement(rotated, 'a')
    }

    expect(rotated).toEqual(plan)
  })

  it('should give back the original after four turns of a table whose turn falls between grid lines', () => {
    const plan = planOf(table('a', 510, 160, { widthCm: 70, depthCm: 140 }))

    let rotated = plan
    for (let turn = 0; turn < 4; turn += 1) {
      rotated = rotateElement(rotated, 'a')
    }

    expect(rotated).toEqual(plan)
  })

  it('should keep a table at the edge of the hall inside after turning', () => {
    const plan = planOf(table('a', 1120, 200))

    expect(elementOf(rotateElement(plan, 'a'), 'a')).toMatchObject({
      x: 1020,
      widthCm: 180,
    })
  })

  it('should refuse to turn an element whose turned size does not fit the hall', () => {
    const plan: DraftPlan = {
      ...planOf(
        table('wall', 0, 0, {
          kind: SeatingElementKind.WALL,
          widthCm: 3000,
          depthCm: 10,
        }),
      ),
      widthCm: 3000,
      depthCm: 1000,
    }

    expect(canRotateElement(plan, 'wall')).toBe(false)
    expect(rotateElement(plan, 'wall')).toBe(plan)
  })

  it('should allow the turn of an element whose turned size fits', () => {
    expect(canRotateElement(planOf(table('a', 100, 200)), 'a')).toBe(true)
    expect(canRotateElement(planOf(table('a', 100, 200)), 'missing')).toBe(
      false,
    )
  })
})

describe('isElementInHall', () => {
  const hall = { widthCm: 1200, depthCm: 1960 }

  it('should take an element that ends at the walls', () => {
    expect(isElementInHall(hall, table('a', 1120, 1780))).toBe(true)
  })

  it.each([
    ['past the right wall', table('a', 1130, 0)],
    ['past the back wall', table('a', 0, 1790)],
    ['before the left wall', table('a', -10, 0)],
  ])('should refuse an element %s', (_, element) => {
    expect(isElementInHall(hall, element)).toBe(false)
  })
})

describe('duplicateElements', () => {
  it('should put the copy of a vertical table below it', () => {
    const { plan, keys } = duplicateElements(planOf(table('a', 100, 200)), [
      'a',
    ])

    expect(keys).toHaveLength(1)
    expect(positionOf(plan, keys[0])).toEqual({ x: 100, y: 380 })
  })

  it('should put the copy of a horizontal table right of it', () => {
    const { plan, keys } = duplicateElements(
      planOf(table('a', 100, 200, { widthCm: 180, depthCm: 80 })),
      ['a'],
    )

    expect(positionOf(plan, keys[0])).toEqual({ x: 280, y: 200 })
  })

  it('should continue a column of tables right below its last one', () => {
    const { plan, keys } = duplicateElements(
      planOf(table('a', 100, 200), table('b', 100, 380), table('c', 100, 560)),
      ['a', 'b', 'c'],
    )

    expect(keys.map((key) => positionOf(plan, key))).toEqual([
      { x: 100, y: 740 },
      { x: 100, y: 920 },
      { x: 100, y: 1100 },
    ])
  })

  it('should give the copies new keys and seat labels, and neither ids nor occupants', () => {
    const original = table('a', 100, 200, {
      id: 3,
      seats: [
        seat('s1', SeatingSide.LEFT, 0, '1', {
          id: 7,
          occupant: { id: 9, username: 'anna', nickname: null, clanTag: null },
        }),
        seat('s2', SeatingSide.LEFT, 1, '2', { id: 8 }),
      ],
    })

    const { plan, keys } = duplicateElements(planOf(original), ['a'])

    const copy = elementOf(plan, keys[0])
    expect(copy.id).toBeUndefined()
    expect(copy.key).not.toBe('a')
    expect(copy.seats.map((entry) => entry.label)).toEqual(['3', '4'])
    expect(copy.seats.map((entry) => entry.side)).toEqual([
      SeatingSide.LEFT,
      SeatingSide.LEFT,
    ])
    expect(copy.seats.every((entry) => entry.id === undefined)).toBe(true)
    expect(copy.seats.every((entry) => entry.occupant === null)).toBe(true)
    expect(copy.seats.every((entry) => !['s1', 's2'].includes(entry.key))).toBe(
      true,
    )
    expect(elementOf(plan, 'a')).toEqual(original)
  })

  it('should keep a copy at the bottom edge inside the hall', () => {
    const { plan, keys } = duplicateElements(planOf(table('a', 100, 1780)), [
      'a',
    ])

    expect(positionOf(plan, keys[0])).toEqual({ x: 100, y: 1780 })
  })
})

describe('removeElements', () => {
  it('should remove the selected elements', () => {
    const plan = planOf(table('a', 100, 200), table('b', 400, 200))

    expect(
      removeElements(plan, ['a']).elements.map((element) => element.key),
    ).toEqual(['b'])
  })
})

describe('setSeatCount', () => {
  it('should add seats at the end of the side with the next labels', () => {
    const plan = planOf(table('a', 100, 200))

    const changed = setSeatCount(plan, 'a', SeatingSide.RIGHT, 2)

    expect(
      elementOf(changed, 'a').seats.map(({ side, position, label }) => ({
        side,
        position,
        label,
      })),
    ).toEqual([
      { side: SeatingSide.RIGHT, position: 0, label: '1' },
      { side: SeatingSide.RIGHT, position: 1, label: '2' },
    ])
  })

  it('should remove seats from the end of the side', () => {
    const plan = setSeatCount(
      planOf(table('a', 100, 200)),
      'a',
      SeatingSide.RIGHT,
      2,
    )

    const changed = setSeatCount(plan, 'a', SeatingSide.RIGHT, 1)

    expect(
      elementOf(changed, 'a').seats.map(({ position, label }) => ({
        position,
        label,
      })),
    ).toEqual([{ position: 0, label: '1' }])
  })

  it('should keep a side to at most 20 seats', () => {
    const changed = setSeatCount(
      planOf(table('a', 100, 200)),
      'a',
      SeatingSide.LEFT,
      25,
    )

    expect(elementOf(changed, 'a').seats).toHaveLength(20)
  })
})

describe('renameSeat', () => {
  it('should change the label of the seat', () => {
    const plan = planOf(
      table('a', 100, 200, { seats: [seat('s1', SeatingSide.LEFT, 0, '1')] }),
    )

    expect(elementOf(renameSeat(plan, 's1', 'A12'), 'a').seats[0].label).toBe(
      'A12',
    )
  })
})

describe('setElementLabel', () => {
  it('should label only the given element', () => {
    const plan = planOf(
      table('area', 0, 0, { kind: SeatingElementKind.AREA, label: 'Bühne' }),
      table('t1', 400, 0),
    )

    const changed = setElementLabel(plan, 'area', 'Bar')

    expect(elementOf(changed, 'area').label).toBe('Bar')
    expect(elementOf(changed, 't1')).toBe(elementOf(plan, 't1'))
    expect(elementOf(plan, 'area').label).toBe('Bühne')
  })
})

describe('nextSeatLabel', () => {
  it('should count on from the highest plain number', () => {
    const plan = planOf(
      table('a', 100, 200, {
        seats: [
          seat('s1', SeatingSide.LEFT, 0, '1'),
          seat('s2', SeatingSide.LEFT, 1, '7'),
          seat('s3', SeatingSide.LEFT, 2, 'A12'),
        ],
      }),
    )

    expect(nextSeatLabel(plan)).toBe('8')
  })

  it('should start at 1', () => {
    expect(nextSeatLabel(planOf())).toBe('1')
  })
})

describe('isSeatLabelTaken', () => {
  const plan = planOf(
    table('a', 100, 200, {
      seats: [
        seat('s1', SeatingSide.LEFT, 0, 'A12'),
        seat('s2', SeatingSide.LEFT, 1, '2'),
      ],
    }),
  )

  it('should find a label that differs only in case and surrounding spaces', () => {
    expect(isSeatLabelTaken(plan, ' a12 ', 's2')).toBe(true)
  })

  it('should not count the seat itself', () => {
    expect(isSeatLabelTaken(plan, ' a12 ', 's1')).toBe(false)
  })
})

describe('resizeHall', () => {
  const plan = planOf(table('a', 1000, 200))

  it('should refuse a hall that cuts an element', () => {
    expect(resizeHall(plan, { widthCm: 1050, depthCm: 1960 })).toBeNull()
  })

  it('should take a hall the elements fit in', () => {
    expect(resizeHall(plan, { widthCm: 1500, depthCm: 1380 })).toMatchObject({
      widthCm: 1500,
      depthCm: 1380,
    })
  })
})

describe('tableSizePresets', () => {
  it('should list the distinct table sizes, the larger side first', () => {
    const plan = planOf(
      table('a', 0, 0, { widthCm: 180, depthCm: 80 }),
      table('b', 0, 0, { widthCm: 80, depthCm: 180 }),
      table('c', 0, 0, { widthCm: 140, depthCm: 70 }),
      table('d', 0, 0, { widthCm: 120, depthCm: 140 }),
      table('e', 0, 0, {
        kind: SeatingElementKind.AREA,
        widthCm: 1200,
        depthCm: 150,
      }),
    )

    expect(tableSizePresets(plan)).toEqual([
      { widthCm: 180, depthCm: 80 },
      { widthCm: 140, depthCm: 70 },
      { widthCm: 140, depthCm: 120 },
    ])
  })
})

describe('removedOccupiedSeats', () => {
  const saved: SeatingPlanEntry = {
    id: 1,
    name: 'Halle',
    widthCm: 1200,
    depthCm: 1960,
    isActive: true,
    version: 0,
    elements: [
      {
        id: 3,
        kind: SeatingElementKind.TABLE,
        label: '',
        x: 100,
        y: 200,
        widthCm: 80,
        depthCm: 180,
        seats: [
          {
            id: 10,
            side: SeatingSide.LEFT,
            position: 0,
            label: '4',
            occupant: {
              id: 9,
              username: 'anna',
              nickname: null,
              clanTag: null,
            },
          },
          {
            id: 11,
            side: SeatingSide.LEFT,
            position: 1,
            label: '5',
            occupant: null,
          },
          {
            id: 12,
            side: SeatingSide.LEFT,
            position: 2,
            label: '6',
            occupant: {
              id: 8,
              username: 'orga',
              nickname: null,
              clanTag: null,
            },
          },
        ],
      },
    ],
  }

  it('should list the removed seats someone sits on', () => {
    const plan = planOf(
      table('e3', 100, 200, {
        id: 3,
        seats: [
          seat('s12', SeatingSide.LEFT, 0, '6', {
            id: 12,
            occupant: {
              id: 8,
              username: 'orga',
              nickname: null,
              clanTag: null,
            },
          }),
        ],
      }),
    )

    expect(removedOccupiedSeats(saved, plan)).toEqual([
      { seatId: 10, userId: 9, username: 'anna', label: '4' },
    ])
  })
})

describe('toEditBody', () => {
  it('should send the ids of the stored rows, none for new ones, and neither keys nor occupants', () => {
    const plan = planOf(
      table('e3', 100, 200, {
        id: 3,
        seats: [
          seat('s10', SeatingSide.LEFT, 0, ' 4 ', {
            id: 10,
            occupant: {
              id: 9,
              username: 'anna',
              nickname: null,
              clanTag: null,
            },
          }),
          seat('s-new-1', SeatingSide.LEFT, 1, '5'),
        ],
      }),
      table('e-new-2', 400, 200, {
        kind: SeatingElementKind.AREA,
        label: ' Bühne ',
      }),
    )

    expect(toEditBody(plan, [{ seatId: 12, userId: 8 }])).toEqual({
      name: 'Halle',
      widthCm: 1200,
      depthCm: 1960,
      elements: [
        {
          id: 3,
          kind: SeatingElementKind.TABLE,
          label: '',
          x: 100,
          y: 200,
          widthCm: 80,
          depthCm: 180,
          seats: [
            { id: 10, side: SeatingSide.LEFT, position: 0, label: '4' },
            { side: SeatingSide.LEFT, position: 1, label: '5' },
          ],
        },
        {
          kind: SeatingElementKind.AREA,
          label: 'Bühne',
          x: 400,
          y: 200,
          widthCm: 80,
          depthCm: 180,
          seats: [],
        },
      ],
      confirmedRemovals: [{ seatId: 12, userId: 8 }],
    })
  })
})
