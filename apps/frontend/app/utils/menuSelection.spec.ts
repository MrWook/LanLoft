import { describe, expect, it } from 'vitest'
import type { MenuRoutes } from '~/composables/useSettings'
import { activeMenuKeys, menuIdsToSave } from './menuSelection'

const menu: MenuRoutes[] = [
  {
    id: 1,
    key: 'general',
    isActive: true,
    children: [
      { id: 2, key: 'faq', isActive: true },
      { id: 3, key: 'rules', isActive: false },
    ],
  },
  { id: 4, key: 'admin', isActive: false, children: [{ id: 5, key: 'users' }] },
  { id: 6, key: 'home', isActive: true },
]

describe('activeMenuKeys', () => {
  it('returns only the active leaves of a nested tree', () => {
    expect(activeMenuKeys(menu)).toEqual(['faq', 'home'])
  })

  it('returns nothing for an empty tree', () => {
    expect(activeMenuKeys([])).toEqual([])
  })
})

describe('menuIdsToSave', () => {
  it('adds the parent of a selected leaf', () => {
    expect(menuIdsToSave(['faq'], menu)).toEqual([1, 2])
  })

  it('leaves out a parent without a selected child', () => {
    expect(menuIdsToSave(['home'], menu)).toEqual([6])
  })

  it('returns nothing for an empty selection', () => {
    expect(menuIdsToSave([], menu)).toEqual([])
  })
})
