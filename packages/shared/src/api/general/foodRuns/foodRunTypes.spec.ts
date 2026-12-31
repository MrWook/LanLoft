import { describe, expect, it } from 'vitest'
import {
  FoodRunStatus,
  isFoodRunAcceptingLines,
  isFoodRunStatusChangeAllowed,
} from './foodRunTypes'

describe('isFoodRunStatusChangeAllowed', () => {
  it('allows open to ordered, open to canceled, ordered to delivered and ordered to canceled only', () => {
    const allowed = new Set([
      `${FoodRunStatus.OPEN}>${FoodRunStatus.ORDERED}`,
      `${FoodRunStatus.OPEN}>${FoodRunStatus.CANCELED}`,
      `${FoodRunStatus.ORDERED}>${FoodRunStatus.DELIVERED}`,
      `${FoodRunStatus.ORDERED}>${FoodRunStatus.CANCELED}`,
    ])
    const statuses = Object.values(FoodRunStatus)
    for (const from of statuses) {
      for (const to of statuses) {
        expect(isFoodRunStatusChangeAllowed(from, to), `${from}>${to}`).toBe(
          allowed.has(`${from}>${to}`),
        )
      }
    }
  })
})

describe('isFoodRunAcceptingLines', () => {
  const deadline = new Date('2026-11-23T20:00:00.000Z')
  const run = { status: FoodRunStatus.OPEN, deadline: deadline.toISOString() }

  it('accepts lines only while open and before the deadline', () => {
    expect(isFoodRunAcceptingLines(run, new Date(deadline.getTime() - 1))).toBe(
      true,
    )
    expect(isFoodRunAcceptingLines(run, deadline)).toBe(false)
    expect(
      isFoodRunAcceptingLines(
        { ...run, status: FoodRunStatus.ORDERED },
        new Date(deadline.getTime() - 60_000),
      ),
    ).toBe(false)
  })
})
