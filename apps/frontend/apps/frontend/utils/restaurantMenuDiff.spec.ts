import { describe, expect, it } from 'vitest'
import restaurantMenuDiff from './restaurantMenuDiff'

describe('restaurantMenuDiff', () => {
  it('lists the changed price, the added and the removed dish', () => {
    expect(
      restaurantMenuDiff(
        [
          { name: 'A', price: 800 },
          { name: 'B', price: 900 },
        ],
        [
          { name: 'a', price: 850 },
          { name: 'C', price: 700 },
        ],
      ),
    ).toEqual({
      added: ['C'],
      changed: [{ name: 'A', from: 800, to: 850 }],
      removed: ['B'],
    })
  })

  it('pairs the n-th dish of a name with the n-th of the same name', () => {
    expect(
      restaurantMenuDiff(
        [
          { name: 'A', price: 800 },
          { name: ' a ', price: 800 },
        ],
        [{ name: 'A', price: 800 }],
      ),
    ).toEqual({ added: [], changed: [], removed: ['a'] })
  })

  it('finds nothing in equal menus', () => {
    const menu = [
      { name: 'A', price: 800 },
      { name: 'B', price: 900 },
    ]

    expect(restaurantMenuDiff(menu, [...menu].reverse())).toEqual({
      added: [],
      changed: [],
      removed: [],
    })
  })
})
