import { describe, expect, it } from 'vitest'
import {
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type {
  OfferBundle,
  OfferItem,
  OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  addToCart,
  type CartLine,
  cartRows,
  cartTotal,
  maxCartQuantity,
  setCartQuantity,
  toExpectedPrices,
  toRequestLines,
} from './orderCart'

const cola: OfferItem = {
  id: 1,
  name: 'Cola',
  description: '0,5 l',
  price: 250,
  listPrice: 250,
  discountId: null,
  stock: null,
  imagePath: null,
  tagIds: [],
}

const chips: OfferItem = {
  id: 2,
  name: 'Chips',
  description: 'Paprika',
  price: 300,
  listPrice: 300,
  discountId: null,
  stock: 3,
  imagePath: '/files/chips.png',
  tagIds: [],
}

const menu: OfferBundle = {
  id: 1,
  name: 'Menü',
  description: 'Cola und Chips',
  price: 500,
  listPrice: 500,
  discountId: null,
  available: 3,
  imagePath: null,
  tagIds: [],
  contents: [
    { itemId: 1, name: 'Cola', quantity: 1 },
    { itemId: 2, name: 'Chips', quantity: 1 },
  ],
}

const catalog: OrderCatalogPayload = {
  items: [cola, chips],
  bundles: [menu],
  paymentMethods: [{ id: 1, name: 'Bar', kind: PaymentMethodKind.MANUAL }],
  discounts: [],
  serverNow: '',
}

const colaLine: CartLine = {
  kind: OrderLineKind.ITEM,
  id: cola.id,
  name: cola.name,
  price: cola.price,
  quantity: 1,
}

const menuLine: CartLine = {
  kind: OrderLineKind.BUNDLE,
  id: menu.id,
  name: menu.name,
  price: menu.price,
  quantity: 1,
}

describe('maxCartQuantity', () => {
  it.each([
    [null, 20],
    [100, 20],
    [20, 20],
    [3, 3],
    [0, 0],
  ])('should allow %s available at most %s of a line', (available, max) => {
    expect(maxCartQuantity(available)).toBe(max)
  })
})

describe('addToCart', () => {
  it('should add an item as a line of one', () => {
    expect(addToCart([], OrderLineKind.ITEM, cola, catalog)).toEqual([colaLine])
  })

  it('should add a bundle as a line of one', () => {
    expect(addToCart([], OrderLineKind.BUNDLE, menu, catalog)).toEqual([
      menuLine,
    ])
  })

  it('should add the same entry twice as one line of two', () => {
    const cart = addToCart(
      addToCart([], OrderLineKind.ITEM, cola, catalog),
      OrderLineKind.ITEM,
      cola,
      catalog,
    )

    expect(cart).toEqual([{ ...colaLine, quantity: 2 }])
  })

  it('should keep an item and a bundle with the same id apart', () => {
    const cart = addToCart(
      addToCart([], OrderLineKind.ITEM, cola, catalog),
      OrderLineKind.BUNDLE,
      menu,
      catalog,
    )

    expect(cart).toEqual([colaLine, menuLine])
  })

  it('should add to the line of the entry and leave the others as they are', () => {
    const cart = addToCart(
      [colaLine, { ...menuLine, quantity: 4 }],
      OrderLineKind.ITEM,
      cola,
      catalog,
    )

    expect(cart).toEqual([
      { ...colaLine, quantity: 2 },
      { ...menuLine, quantity: 4 },
    ])
  })

  it('should stay at 20 of an item without a stock', () => {
    const full = { ...colaLine, quantity: 20 }

    expect(addToCart([full], OrderLineKind.ITEM, cola, catalog)).toEqual([full])
  })

  it('should stay at the stock of an item', () => {
    let cart: CartLine[] = []
    for (let click = 0; click < 5; click += 1) {
      cart = addToCart(cart, OrderLineKind.ITEM, chips, catalog)
    }

    expect(cart).toEqual([
      {
        kind: OrderLineKind.ITEM,
        id: chips.id,
        name: chips.name,
        price: chips.price,
        quantity: 3,
      },
    ])
  })

  it('should stay at the available count of a bundle', () => {
    const full = { ...menuLine, quantity: 3 }

    expect(addToCart([full], OrderLineKind.BUNDLE, menu, catalog)).toEqual([
      full,
    ])
  })

  it('should not lower a line that passes the stock already', () => {
    const over = { ...menuLine, quantity: 5 }

    expect(addToCart([over], OrderLineKind.BUNDLE, menu, catalog)).toEqual([
      over,
    ])
  })

  it('should not add a sold out entry', () => {
    expect(
      addToCart([], OrderLineKind.ITEM, { ...cola, stock: 0 }, catalog),
    ).toEqual([])
  })

  it('should not change the cart it got', () => {
    const cart = [colaLine]

    addToCart(cart, OrderLineKind.ITEM, cola, catalog)

    expect(cart).toEqual([colaLine])
  })

  // Chips has a stock of 3 and every menu holds one, the server checks both lines summed up
  it('should stay at the stock an item has left next to a bundle holding it', () => {
    const twoMenus = { ...menuLine, quantity: 2 }
    const chipsLine = addToCart([twoMenus], OrderLineKind.ITEM, chips, catalog)

    expect(addToCart(chipsLine, OrderLineKind.ITEM, chips, catalog)).toEqual(
      chipsLine,
    )
  })

  it('should stay at the bundles the stock of their contents has left next to the other lines', () => {
    const twoChips = {
      kind: OrderLineKind.ITEM,
      id: chips.id,
      name: chips.name,
      price: chips.price,
      quantity: 2,
    }
    const cart = addToCart([twoChips], OrderLineKind.BUNDLE, menu, catalog)

    expect(cart).toEqual([twoChips, menuLine])
    expect(addToCart(cart, OrderLineKind.BUNDLE, menu, catalog)).toEqual(cart)
  })
})

describe('setCartQuantity', () => {
  it('should set the quantity of the line', () => {
    expect(setCartQuantity([colaLine], OrderLineKind.ITEM, cola.id, 7)).toEqual(
      [{ ...colaLine, quantity: 7 }],
    )
  })

  it('should remove the line at 0', () => {
    expect(
      setCartQuantity([colaLine, menuLine], OrderLineKind.ITEM, cola.id, 0),
    ).toEqual([menuLine])
  })

  it('should cap the quantity at 20', () => {
    expect(
      setCartQuantity([colaLine], OrderLineKind.ITEM, cola.id, 25),
    ).toEqual([{ ...colaLine, quantity: 20 }])
  })

  it('should only change the line of the kind and the id', () => {
    expect(
      setCartQuantity([colaLine, menuLine], OrderLineKind.BUNDLE, menu.id, 2),
    ).toEqual([colaLine, { ...menuLine, quantity: 2 }])
  })

  it('should leave the cart as it is without that line', () => {
    expect(setCartQuantity([colaLine], OrderLineKind.ITEM, 99, 2)).toEqual([
      colaLine,
    ])
  })
})

describe('cartRows', () => {
  it('should show the available count of an item and of a bundle', () => {
    const rows = cartRows([colaLine, { ...menuLine, quantity: 2 }], catalog)

    expect(rows).toEqual([
      { ...colaLine, available: null, problem: null, discount: null },
      { ...menuLine, quantity: 2, available: 3, problem: null, discount: null },
    ])
  })

  it('should take the name and the price the catalog has now', () => {
    const renamed: OrderCatalogPayload = {
      ...catalog,
      items: [{ ...cola, name: 'Cola Zero', price: 275 }, chips],
    }

    expect(cartRows([colaLine], renamed)).toEqual([
      {
        ...colaLine,
        name: 'Cola Zero',
        price: 275,
        available: null,
        problem: null,
        discount: null,
      },
    ])
  })

  it('should mark a line the catalog no longer lists and keep its name and price', () => {
    const withoutCola: OrderCatalogPayload = { ...catalog, items: [chips] }

    expect(cartRows([colaLine], withoutCola)).toEqual([
      { ...colaLine, available: null, problem: 'unavailable', discount: null },
    ])
  })

  it('should not take a bundle for the item with the same id', () => {
    const withoutBundles: OrderCatalogPayload = { ...catalog, bundles: [] }

    expect(cartRows([menuLine], withoutBundles)).toEqual([
      { ...menuLine, available: null, problem: 'unavailable', discount: null },
    ])
  })

  it('should mark a line whose quantity passes the available count', () => {
    const rows = cartRows([{ ...menuLine, quantity: 4 }], catalog)

    expect(rows).toEqual([
      {
        ...menuLine,
        quantity: 4,
        available: 3,
        problem: 'stock',
        discount: null,
      },
    ])
  })

  it('should not mark a line that is exactly the available count', () => {
    const rows = cartRows([{ ...menuLine, quantity: 3 }], catalog)

    expect(rows[0].problem).toBeNull()
  })

  it('should mark a line of a sold out item', () => {
    const soldOut: OrderCatalogPayload = {
      ...catalog,
      items: [{ ...cola, stock: 0 }, chips],
    }

    expect(cartRows([colaLine], soldOut)).toEqual([
      { ...colaLine, available: 0, problem: 'stock', discount: null },
    ])
  })

  // A bundle that needs two of chips next to a menu: 2 + 1 of a stock of 3 are fine, a second menu is one too many
  it('should mark the lines that pass a stock they share', () => {
    const party: OfferBundle = {
      ...menu,
      id: 2,
      name: 'Party',
      available: 1,
      contents: [{ itemId: chips.id, name: chips.name, quantity: 2 }],
    }
    const shared = { ...catalog, bundles: [menu, party] }
    const partyLine = { ...menuLine, id: party.id, name: party.name }

    expect(
      cartRows([menuLine, partyLine], shared).map(({ available, problem }) => ({
        available,
        problem,
      })),
    ).toEqual([
      { available: 1, problem: null },
      { available: 1, problem: null },
    ])
    expect(
      cartRows([{ ...menuLine, quantity: 2 }, partyLine], shared).map(
        ({ available, problem }) => ({ available, problem }),
      ),
    ).toEqual([
      { available: 1, problem: 'stock' },
      { available: 0, problem: 'stock' },
    ])
  })

  it('should mark an item and a bundle holding it that pass its stock together', () => {
    const chipsLine = {
      kind: OrderLineKind.ITEM,
      id: chips.id,
      name: chips.name,
      price: chips.price,
      quantity: 2,
    }

    expect(
      cartRows([chipsLine, { ...menuLine, quantity: 2 }], catalog).map(
        ({ available, problem }) => ({ available, problem }),
      ),
    ).toEqual([
      { available: 1, problem: 'stock' },
      { available: 1, problem: 'stock' },
    ])
  })
})

describe('cartTotal', () => {
  it('should be 0 for an empty cart', () => {
    expect(cartTotal([])).toBe(0)
  })

  it('should sum the price of every line times its quantity', () => {
    const rows = cartRows(
      [
        { ...colaLine, quantity: 2 },
        { ...menuLine, quantity: 3 },
      ],
      catalog,
    )

    expect(cartTotal(rows)).toBe(2 * 250 + 3 * 500)
  })
})

describe('toRequestLines', () => {
  it('should keep only the kind, the id and the quantity', () => {
    expect(toRequestLines([colaLine, { ...menuLine, quantity: 2 }])).toEqual([
      { kind: 'item', id: 1, quantity: 1 },
      { kind: 'bundle', id: 1, quantity: 2 },
    ])
  })
})

describe('toExpectedPrices', () => {
  it('should name the unit price the cart shows for each item and bundle', () => {
    const rows = cartRows([colaLine, { ...menuLine, quantity: 2 }], {
      ...catalog,
      items: [{ ...cola, price: 200, discountId: 3 }, chips],
    })

    expect(toExpectedPrices(rows)).toEqual({
      'item:1': 200,
      'itemGroup:1': 500,
    })
  })
})
