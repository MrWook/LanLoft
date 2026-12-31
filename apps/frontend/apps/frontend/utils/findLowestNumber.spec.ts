import { describe, expect, it } from 'vitest'
import findLowestNumber from './findLowestNumber'

describe('findLowestNumber', () => {
  it('should return the lowest number', () => {
    expect(findLowestNumber([3, -2, 7, 0])).toBe(-2)
  })

  it('should return the only number of a single entry list', () => {
    expect(findLowestNumber([5])).toBe(5)
  })

  it('should return undefined for an empty list', () => {
    expect(findLowestNumber([])).toBeUndefined()
  })
})
