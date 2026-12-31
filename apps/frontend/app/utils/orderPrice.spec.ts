import { describe, expect, it } from 'vitest'
import { ORDER_PRICE_MAX } from '@repo/shared/src/api/general/orders/orderTypes'
import {
  formatPriceInput,
  parsePriceInput,
  parseTypedPrice,
} from './orderPrice'

describe('parsePriceInput', () => {
  it.each([
    ['2.5', 250],
    ['0.1', 10],
    ['0.29', 29],
    ['1.15', 115],
    ['12', 1200],
    ['0', 0],
    ['0.00', 0],
    ['1000', 100000],
    [' 3.20 ', 320],
  ])('should turn %s euros into %i cents', (text, cents) => {
    expect(parsePriceInput(text)).toBe(cents)
  })

  it.each(['', ' ', '-1', '1.005', '1,5', '1e2', 'abc', '.5', '2.'])(
    'should not take "%s" for a price',
    (text) => {
      expect(parsePriceInput(text)).toBeNull()
    },
  )
})

describe('formatPriceInput', () => {
  it.each([
    [250, '2.50'],
    [10, '0.10'],
    [0, '0.00'],
    [100000, '1000.00'],
  ])('should show %i cents as %s euros', (cents, text) => {
    expect(formatPriceInput(cents)).toBe(text)
  })

  it('should show what parsePriceInput takes back', () => {
    expect(parsePriceInput(formatPriceInput(1999))).toBe(1999)
  })
})

describe('parseTypedPrice', () => {
  it.each([
    ['9,50', 950],
    ['9.5', 950],
    [' 12 ', 1200],
  ])('should turn %s euros into %i cents', (text, cents) => {
    expect(parseTypedPrice(text)).toBe(cents)
  })

  it('should not take a price above the highest of an order item', () => {
    expect(parseTypedPrice(String(ORDER_PRICE_MAX / 100))).toBe(ORDER_PRICE_MAX)
    expect(parseTypedPrice(String(ORDER_PRICE_MAX / 100 + 1))).toBeNull()
  })

  it.each(['', 'abc', '1,005'])('should not take "%s" for a price', (text) => {
    expect(parseTypedPrice(text)).toBeNull()
  })
})
