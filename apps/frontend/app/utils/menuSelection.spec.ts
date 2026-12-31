import { describe, expect, it } from 'vitest'
import type { MenuRoutes } from '~/composables/useSettings'
import {
  activeMenuIds,
  activeMenuKeys,
  isSameMenuSelection,
  menuIdsToSave,
  mergeMenuSelection,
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

describe('isSameMenuSelection', () => {
  it('is the same with the same leaves in any order', () => {
    expect(isSameMenuSelection(['home', 'faq'], ['faq', 'home'])).toBe(true)
  })

  it('differs with a leaf added', () => {
    expect(isSameMenuSelection(['faq', 'home', 'rules'], ['faq', 'home'])).toBe(
      false,
    )
  })

  it('differs with a leaf removed', () => {
    expect(isSameMenuSelection(['faq'], ['faq', 'home'])).toBe(false)
  })

  it('differs with a leaf swapped for another', () => {
    expect(isSameMenuSelection(['faq', 'rules'], ['faq', 'home'])).toBe(false)
  })
})

describe('mergeMenuSelection', () => {
  it('keeps a ticked leaf and takes over a leaf another admin ticked', () => {
    expect(
      mergeMenuSelection(
        ['faq', 'home', 'rules'],
        ['faq', 'home'],
        ['faq', 'home', 'users'],
      ),
    ).toEqual(['faq', 'home', 'users', 'rules'])
  })

  it('keeps an unticked leaf off while another admin unticked another one', () => {
    expect(mergeMenuSelection(['home'], ['faq', 'home'], ['faq'])).toEqual([])
  })

  it('keeps an unticked leaf off that another admin left on', () => {
    expect(
      mergeMenuSelection(['home'], ['faq', 'home'], ['faq', 'home', 'rules']),
    ).toEqual(['home', 'rules'])
  })
})
