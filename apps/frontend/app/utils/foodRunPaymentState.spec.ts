import { describe, expect, it } from 'vitest'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { foodRunPaymentState } from './foodRunPaymentState'

const facts = {
  status: FoodRunStatus.ORDERED,
  isHost: false,
  payment: FoodRunPayment.CASH,
  chargedAmount: 0,
  paidAt: null,
}
const PAID_AT = '2026-11-24T19:00:00.000Z'

describe('foodRunPaymentState', () => {
  it('settles the host whatever they chose', () => {
    expect(
      foodRunPaymentState({
        ...facts,
        isHost: true,
        payment: FoodRunPayment.BALANCE,
      }),
    ).toBe('host')
  })

  it('names a share booked from the balance, refunded once the run is canceled', () => {
    expect(foodRunPaymentState({ ...facts, chargedAmount: 800 })).toBe(
      'charged',
    )
    expect(
      foodRunPaymentState({
        ...facts,
        status: FoodRunStatus.CANCELED,
        chargedAmount: 800,
      }),
    ).toBe('refunded')
  })

  it('asks to hand back cash paid for a canceled run and says nothing otherwise', () => {
    const canceled = { ...facts, status: FoodRunStatus.CANCELED }
    expect(foodRunPaymentState({ ...canceled, paidAt: PAID_AT })).toBe(
      'cashHandBack',
    )
    expect(foodRunPaymentState(canceled)).toBeNull()
  })

  it('waits for the send of an open run paid from the balance', () => {
    expect(
      foodRunPaymentState({
        ...facts,
        status: FoodRunStatus.OPEN,
        payment: FoodRunPayment.BALANCE,
      }),
    ).toBe('balance')
  })

  it('tells an open from a paid cash share, also of a balance payer the balance did not cover', () => {
    expect(foodRunPaymentState(facts)).toBe('cashOpen')
    expect(foodRunPaymentState({ ...facts, paidAt: PAID_AT })).toBe('cashPaid')
    expect(
      foodRunPaymentState({ ...facts, payment: FoodRunPayment.BALANCE }),
    ).toBe('cashOpen')
  })
})
