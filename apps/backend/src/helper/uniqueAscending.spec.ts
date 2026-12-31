import { describe, expect, it } from 'vitest'
import uniqueAscending from './uniqueAscending'

describe('uniqueAscending', () => {
  it('should drop duplicates and sort numerically', () => {
    expect(uniqueAscending([10, 2, 10, 1, 2])).toEqual([1, 2, 10])
  })

  it('should return an empty list for no ids', () => {
    expect(uniqueAscending([])).toEqual([])
  })
})
