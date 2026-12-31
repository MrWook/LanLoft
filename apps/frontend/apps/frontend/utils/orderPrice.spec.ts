import { describe, expect, it } from 'vitest'
import { formatPriceInput, parsePriceInput } from './orderPrice'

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
