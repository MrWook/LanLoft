import { describe, expect, it } from 'vitest'
import { bundleStatus, catalogStatusColor, itemStatus } from './catalogStatus'

describe('catalogStatus', () => {
  it.each([
    [{ isActive: true, stock: null }, 'active'],
    [{ isActive: true, stock: 3 }, 'active'],
    [{ isActive: true, stock: 0 }, 'soldOut'],
    [{ isActive: false, stock: 0 }, 'inactive'],
  ] as const)('should give an item %o the status %s', (item, status) => {
    expect(itemStatus(item)).toBe(status)
  })

  const items = [
    { id: 1, stock: null },
    { id: 2, stock: 1 },
  ]

  it.each([
    [[{ itemId: 1, name: 'Cola', quantity: 5 }], 'active'],
    [[{ itemId: 2, name: 'Pizza', quantity: 1 }], 'active'],
    [[{ itemId: 2, name: 'Pizza', quantity: 2 }], 'soldOut'],
    // an item no longer in the catalog limits nothing
    [[{ itemId: 9, name: 'Gone', quantity: 1 }], 'active'],
  ] as const)(
    'should give a bundle of %o the status %s',
    (contents, status) => {
      expect(
        bundleStatus({ isActive: true, contents: [...contents] }, items),
      ).toBe(status)
    },
  )

  it('should give an inactive bundle the status inactive', () => {
    expect(bundleStatus({ isActive: false, contents: [] }, items)).toBe(
      'inactive',
    )
  })

  it.each([
    ['active', 'success'],
    ['soldOut', 'warning'],
    ['inactive', undefined],
  ] as const)('should colour %s as %s', (status, color) => {
    expect(catalogStatusColor(status)).toBe(color)
  })
})
