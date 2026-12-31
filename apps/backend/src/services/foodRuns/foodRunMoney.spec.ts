import { describe, expect, it } from 'vitest'
import { FoodRunPayment } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import {
  foodRunShares,
  type FoodRunPerson,
  itemTotals,
  planFoodRunBooking,
  sortPeople,
} from './foodRunMoney'

const person = (
  userId: number,
  lines: FoodRunPerson['lines'],
  payment = FoodRunPayment.BALANCE,
): FoodRunPerson => ({ userId, displayName: `user${userId}`, payment, lines })

describe('foodRunShares', () => {
  it('sums quantity times price per person', () => {
    const prices = new Map([
      [1, 950],
      [2, 300],
    ])
    const shares = foodRunShares(
      [
        person(7, [
          { menuItemId: 1, quantity: 2, note: '' },
          { menuItemId: 2, quantity: 1, note: '' },
        ]),
      ],
      prices,
    )
    expect(shares.get(7)).toBe(2200)
  })
})

describe('planFoodRunBooking', () => {
  const balance = FoodRunPayment.BALANCE
  const cash = FoodRunPayment.CASH

  it('charges balance payers and credits the host the sum', () => {
    const plan = planFoodRunBooking({
      hostUserId: 1,
      shares: new Map([
        [2, 2200],
        [3, 800],
      ]),
      payments: new Map([
        [2, balance],
        [3, balance],
      ]),
      balances: new Map([
        [2, 5000],
        [3, 800],
      ]),
    })
    expect(plan.charges).toEqual([
      { userId: 2, amount: 2200 },
      { userId: 3, amount: 800 },
    ])
    expect(plan.cash).toEqual([])
    expect(plan.hostCredit).toBe(3000)
  })

  it("never books the host's own lines", () => {
    const plan = planFoodRunBooking({
      hostUserId: 1,
      shares: new Map([[1, 1000]]),
      payments: new Map([[1, balance]]),
      balances: new Map([[1, 5000]]),
    })
    expect(plan.charges).toEqual([])
    expect(plan.cash).toEqual([1])
    expect(plan.hostCredit).toBe(0)
  })

  it('falls back to cash when the balance does not cover the share', () => {
    const plan = planFoodRunBooking({
      hostUserId: 1,
      shares: new Map([
        [2, 2200],
        [3, 800],
      ]),
      payments: new Map([
        [2, balance],
        [3, balance],
      ]),
      balances: new Map([
        [2, 2199],
        [3, 800],
      ]),
    })
    expect(plan.charges).toEqual([{ userId: 3, amount: 800 }])
    expect(plan.cash).toEqual([2])
    expect(plan.hostCredit).toBe(800)
  })

  it('puts everyone on cash without a host', () => {
    const plan = planFoodRunBooking({
      hostUserId: null,
      shares: new Map([
        [2, 2200],
        [3, 800],
      ]),
      payments: new Map([
        [2, balance],
        [3, cash],
      ]),
      balances: new Map([
        [2, 9999],
        [3, 9999],
      ]),
    })
    expect(plan.charges).toEqual([])
    expect(plan.cash).toEqual([2, 3])
    expect(plan.hostCredit).toBe(0)
  })

  it('skips people with a zero share', () => {
    const plan = planFoodRunBooking({
      hostUserId: 1,
      shares: new Map([
        [2, 0],
        [3, 500],
      ]),
      payments: new Map([
        [2, balance],
        [3, cash],
      ]),
      balances: new Map([[2, 100]]),
    })
    expect(plan.charges).toEqual([])
    expect(plan.cash).toEqual([3])
    expect(plan.hostCredit).toBe(0)
  })
})

describe('sortPeople', () => {
  it('sorts people by display name ignoring case and accents', () => {
    const people = ['zoe', 'Ärger', 'anna'].map((displayName) => ({
      displayName,
    }))
    const sorted = sortPeople(people)
    expect(sorted.map((p) => p.displayName)).toEqual(['anna', 'Ärger', 'zoe'])
    expect(people.map((p) => p.displayName)).toEqual(['zoe', 'Ärger', 'anna'])
  })
})

describe('itemTotals', () => {
  it('totals items across people with their notes', () => {
    const menu = [
      { id: 1, name: 'Burger' },
      { id: 2, name: 'Fries' },
      { id: 3, name: 'Shake' },
    ]
    const people = [
      person(1, [
        { menuItemId: 2, quantity: 1, note: '' },
        { menuItemId: 1, quantity: 2, note: 'no onions' },
      ]),
      person(2, [{ menuItemId: 1, quantity: 1, note: 'extra cheese' }]),
    ]
    expect(itemTotals(people, menu)).toEqual([
      {
        menuItemId: 1,
        name: 'Burger',
        quantity: 3,
        notes: ['no onions', 'extra cheese'],
      },
      { menuItemId: 2, name: 'Fries', quantity: 1, notes: [] },
    ])
  })
})
