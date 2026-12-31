import { describe, expect, it } from 'vitest'
import {
  OrderStatus,
  isOrderCancelable,
  isOrderFinal,
  isOrderStatusChangeAllowed,
  normalizeCardUid,
  orderTotal,
} from '@repo/shared/src/api/general/orders/orderTypes'

describe('isOrderStatusChangeAllowed', () => {
  it.each([
    [OrderStatus.ORDERED, OrderStatus.READY, true],
    [OrderStatus.ORDERED, OrderStatus.DONE, true],
    [OrderStatus.ORDERED, OrderStatus.REJECTED, true],
    [OrderStatus.READY, OrderStatus.ORDERED, true],
    [OrderStatus.READY, OrderStatus.DONE, true],
    [OrderStatus.READY, OrderStatus.REJECTED, true],
    [OrderStatus.DONE, OrderStatus.READY, true],
    // The attendee cancels, not the admin
    [OrderStatus.ORDERED, OrderStatus.CANCELED, false],
    [OrderStatus.ORDERED, OrderStatus.ORDERED, false],
    [OrderStatus.DONE, OrderStatus.ORDERED, false],
    [OrderStatus.DONE, OrderStatus.REJECTED, false],
    [OrderStatus.REJECTED, OrderStatus.ORDERED, false],
    [OrderStatus.CANCELED, OrderStatus.ORDERED, false],
    [OrderStatus.CANCELED, OrderStatus.REJECTED, false],
  ])('%s -> %s is %s', (from, to, allowed) => {
    expect(isOrderStatusChangeAllowed(from, to)).toBe(allowed)
  })
})

describe('isOrderCancelable', () => {
  it.each([
    [OrderStatus.ORDERED, false, true],
    [OrderStatus.ORDERED, true, false],
    [OrderStatus.READY, false, false],
    [OrderStatus.CANCELED, false, false],
  ])('%s, locked %s is %s', (status, isLocked, cancelable) => {
    expect(isOrderCancelable({ status, isLocked })).toBe(cancelable)
  })
})

describe('isOrderFinal', () => {
  it.each([
    [OrderStatus.ORDERED, false],
    [OrderStatus.READY, false],
    [OrderStatus.DONE, false],
    [OrderStatus.REJECTED, true],
    [OrderStatus.CANCELED, true],
  ])('%s is %s', (status, final) => {
    expect(isOrderFinal(status)).toBe(final)
  })
})

describe('orderTotal', () => {
  it('adds up price times quantity of every line', () => {
    expect(
      orderTotal([
        { price: 250, quantity: 2 },
        { price: 1099, quantity: 1 },
      ]),
    ).toBe(1599)
  })

  it('is 0 for no lines', () => {
    expect(orderTotal([])).toBe(0)
  })
})

describe('normalizeCardUid', () => {
  it.each([
    [' a1:b2:c3:d4 ', 'A1B2C3D4'],
    ['04-A2-2B-1C', '04A22B1C'],
    ['a1 b2 c3 d4', 'A1B2C3D4'],
    ['1234567890', '1234567890'],
    ['A1B2', 'A1B2'],
    ['a'.repeat(64), 'A'.repeat(64)],
  ])('turns %j into %j', (input, uid) => {
    expect(normalizeCardUid(input)).toBe(uid)
  })

  it.each([
    ['too short', 'abc'],
    ['not hexadecimal', 'XYZ1'],
    ['too long', 'a'.repeat(65)],
    ['empty', ''],
    ['only separators', ' : - '],
  ])('rejects an uid that is %s', (_reason, input) => {
    expect(normalizeCardUid(input)).toBeNull()
  })
})
