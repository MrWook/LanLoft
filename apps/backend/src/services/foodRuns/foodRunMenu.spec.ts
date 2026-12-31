import { describe, expect, it } from 'vitest'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import FoodRunError from './FoodRunError'
import { checkMenuItemAccess, planMenuEdit } from './foodRunMenu'

const codeOfRefusal = (act: () => unknown) => {
  try {
    act()
  } catch (error) {
    if (error instanceof FoodRunError) {
      return error.code
    }
    throw error
  }
  return undefined
}

const existing = [
  { id: 1, price: 500 },
  { id: 2, price: 700 },
  { id: 3, price: 900 },
]

const body = (
  changes: Partial<Parameters<typeof planMenuEdit>[1]>,
): Parameters<typeof planMenuEdit>[1] => ({
  addedMenuItems: [],
  changedMenuItems: [],
  removedMenuItemIds: [],
  ...changes,
})

describe('planMenuEdit', () => {
  it('removes only the dishes of the run', () => {
    const plan = planMenuEdit(existing, body({ removedMenuItemIds: [2, 42] }))

    expect(plan.removedIds).toEqual([2])
    expect(plan.menuSize).toBe(2)
  })

  it('counts the added dishes into the menu size', () => {
    const plan = planMenuEdit(
      existing,
      body({
        addedMenuItems: [
          { name: 'Pizza', price: 800 },
          { name: 'Salad', price: 600 },
        ],
        removedMenuItemIds: [1],
      }),
    )

    expect(plan.menuSize).toBe(4)
  })

  it('keeps the changed dishes of the run and reports the others as missing', () => {
    const plan = planMenuEdit(
      existing,
      body({
        changedMenuItems: [
          { id: 1, name: 'Pasta' },
          { id: 42, name: 'Gone' },
        ],
      }),
    )

    expect(plan.changed).toEqual([{ id: 1, name: 'Pasta' }])
    expect(plan.missingIds).toEqual([42])
  })

  it('skips a changed dish without a field to set', () => {
    const plan = planMenuEdit(existing, body({ changedMenuItems: [{ id: 1 }] }))

    expect(plan.changed).toEqual([])
  })

  it('reprices only the dishes whose price differs', () => {
    const plan = planMenuEdit(
      existing,
      body({
        changedMenuItems: [
          { id: 1, price: 500 },
          { id: 2, price: 750 },
          { id: 3, name: 'Curry' },
        ],
      }),
    )

    expect(plan.repricedIds).toEqual([2])
  })

  it('refuses a dish that is changed and removed at once', () => {
    expect(
      codeOfRefusal(() =>
        planMenuEdit(
          existing,
          body({
            changedMenuItems: [{ id: 1, name: 'Pasta' }],
            removedMenuItemIds: [1],
          }),
        ),
      ),
    ).toBe(ErrorCodes.foodRunMenuItemUnknown)
  })
})

describe('checkMenuItemAccess', () => {
  const open = { isOpen: true, isAcceptingLines: true }
  const pastDeadline = { isOpen: true, isAcceptingLines: false }

  it('lets the adder change their dish while the run accepts lines', () => {
    expect(
      checkMenuItemAccess(
        { addedByUserId: 7 },
        { userId: 7, isManager: false },
        open,
      ),
    ).toEqual({ isOwn: true })
  })

  it('refuses another user without managing the run', () => {
    expect(
      codeOfRefusal(() =>
        checkMenuItemAccess(
          { addedByUserId: 7 },
          { userId: 8, isManager: false },
          open,
        ),
      ),
    ).toBe(ErrorCodes.accessDenied)
  })

  it('treats a dish without adder as nobody own', () => {
    expect(
      codeOfRefusal(() =>
        checkMenuItemAccess(
          { addedByUserId: null },
          { userId: 8, isManager: false },
          open,
        ),
      ),
    ).toBe(ErrorCodes.accessDenied)
  })

  it('refuses the adder after the deadline', () => {
    expect(
      codeOfRefusal(() =>
        checkMenuItemAccess(
          { addedByUserId: 7 },
          { userId: 7, isManager: false },
          pastDeadline,
        ),
      ),
    ).toBe(ErrorCodes.foodRunNotOpen)
  })

  it('lets a manager change any dish after the deadline while the run is open', () => {
    expect(
      checkMenuItemAccess(
        { addedByUserId: 7 },
        { userId: 1, isManager: true },
        pastDeadline,
      ),
    ).toEqual({ isOwn: false })
  })

  it('refuses a manager once the run is no longer open', () => {
    expect(
      codeOfRefusal(() =>
        checkMenuItemAccess(
          { addedByUserId: 7 },
          { userId: 1, isManager: true },
          { isOpen: false, isAcceptingLines: false },
        ),
      ),
    ).toBe(ErrorCodes.foodRunNotOpen)
  })
})
