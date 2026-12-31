import { describe, expect, it } from 'vitest'
import fitsOnFirstPage, { itemsPerPage } from './fitsOnFirstPage'

describe('fitsOnFirstPage', () => {
  it.each([
    [[], true],
    [null, true],
    [undefined, true],
    [Array.from({ length: itemsPerPage }), true],
    [Array.from({ length: itemsPerPage + 1 }), false],
  ])(
    'should tell whether the items %j fit on the first page',
    (items, fits) => {
      expect(fitsOnFirstPage(items)).toBe(fits)
    },
  )
})
