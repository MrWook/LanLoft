import { describe, expect, it } from 'vitest'
import parseCent from './centInEuros'

describe('parseCent', () => {
  it.each([
    [1250, 12.5],
    [99, 0.99],
    [0, 0],
  ])('should convert %i cent to %d euro', (cent, euro) => {
    expect(parseCent(cent)).toBe(euro)
  })
})
