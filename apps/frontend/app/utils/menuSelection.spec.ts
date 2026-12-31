import { describe, expect, it } from 'vitest'
import type { MenuRoutes } from '~/composables/useSettings'
import {
  activeMenuIds,
  activeMenuKeys,
  isMenuSelectionChanged,
  menuIdsToSave,
} from './menuSelection'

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

describe('activeMenuIds', () => {
  it('returns the stored active entries, parents included', () => {
    expect(activeMenuIds(menu)).toEqual([1, 2, 6])
  })

  it('keeps a parent stored active without an active child', () => {
    expect(
      activeMenuIds([
        {
          id: 1,
          key: 'general',
          isActive: true,
          children: [{ id: 2, key: 'faq', isActive: false }],
        },
      ]),
    ).toEqual([1])
  })

  it('returns nothing for an empty tree', () => {
    expect(activeMenuIds([])).toEqual([])
  })
})

describe('isMenuSelectionChanged', () => {
  it('is unchanged with the stored leaves in any order', () => {
    expect(isMenuSelectionChanged(['home', 'faq'], menu)).toBe(false)
  })

  it('is changed with a leaf added', () => {
    expect(isMenuSelectionChanged(['faq', 'home', 'rules'], menu)).toBe(true)
  })

  it('is changed with a leaf removed', () => {
    expect(isMenuSelectionChanged(['faq'], menu)).toBe(true)
  })

  it('is changed with a leaf swapped for another', () => {
    expect(isMenuSelectionChanged(['faq', 'rules'], menu)).toBe(true)
  })
})
