import { describe, expect, it } from 'vitest'
import { bracketOrder, snakeDeal } from './seeding'

describe('snakeDeal', () => {
  it('deals the items back and forth over the bins', () => {
    expect(snakeDeal([1, 2, 3, 4, 5, 6, 7, 8], 4)).toEqual([
      [1, 8],
      [2, 7],
      [3, 6],
      [4, 5],
    ])
  })

  it('leaves the last bins short when the items do not fill the last row', () => {
    expect(snakeDeal([1, 2, 3, 4, 5, 6], 4)).toEqual([[1], [2], [3, 6], [4, 5]])
  })

  it('returns empty bins for no items', () => {
    expect(snakeDeal([], 3)).toEqual([[], [], []])
  })
})

describe('bracketOrder', () => {
  it('has one position for a single match', () => {
    expect(bracketOrder(1, 2)).toEqual([0])
  })

  it('separates the strongest matches of a 1v1 bracket', () => {
    expect(bracketOrder(4, 2)).toEqual([0, 3, 1, 2])
    expect(bracketOrder(8, 2)).toEqual([0, 7, 3, 4, 1, 6, 2, 5])
  })

  it('keeps the order for a branching of four', () => {
    expect(bracketOrder(4, 4)).toEqual([0, 1, 2, 3])
  })
})
