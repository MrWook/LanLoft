import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import {
  editSeatingPlanBodySchema,
  SEATING_MAX_CONFIRMED_REMOVALS,
} from './editSeatingPlan.schema'

const bodyWith = (removalCount: number) => ({
  version: 0,
  name: 'Hall',
  widthCm: 1000,
  depthCm: 1000,
  elements: [],
  confirmedRemovals: Array.from({ length: removalCount }, (_, index) => ({
    seatId: index + 1,
    userId: index + 1,
  })),
})

describe('editSeatingPlanBodySchema', () => {
  it('takes as many confirmed removals as a plan can hold seats', () => {
    expect(
      Value.Check(
        editSeatingPlanBodySchema,
        bodyWith(SEATING_MAX_CONFIRMED_REMOVALS),
      ),
    ).toBe(true)
  })

  it('refuses more confirmed removals than a plan can hold seats', () => {
    expect(
      Value.Check(
        editSeatingPlanBodySchema,
        bodyWith(SEATING_MAX_CONFIRMED_REMOVALS + 1),
      ),
    ).toBe(false)
  })
})
