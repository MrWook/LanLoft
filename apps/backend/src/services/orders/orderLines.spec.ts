import { describe, expect, it } from 'vitest'
import {
  OrderLineKind,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { RequestedOrderLine } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type { ActiveDiscount } from '@repo/shared/src/api/general/orders/effectivePrice'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import OrderError from './OrderError'
import {
  type CatalogBundleRow,
  type CatalogItemRow,
  type StoredLine,
  bundleAvailability,
  bundleTags,
  bundleLinesAsItems,
  groupLinesByOrder,
  isNewShortage,
  itemTotals,
  mergeLines,
  priceOrder,
  restockQuantity,
  searchedOrderId,
  stockToReturn,
} from './orderLines'

const cola: CatalogItemRow = {
  id: 1,
  name: 'Cola',
  price: 250,
  stock: 5,
  isActive: true,
  // Caffeine, a content, which a bundle holding cola has too
  tagIds: [3],
}
const pizza: CatalogItemRow = {
  id: 2,
  name: 'Pizza',
  price: 800,
  stock: null,
  isActive: true,
  tagIds: [],
}
const chips: CatalogItemRow = {
  id: 3,
  name: 'Chips',
  price: 150,
  stock: 0,
  isActive: false,
  tagIds: [],
}
const items = [cola, pizza, chips]

const menu: CatalogBundleRow = {
  id: 10,
  name: 'Menu',
  price: 1000,
  isActive: true,
  contents: [
    { itemId: 2, quantity: 1 },
    { itemId: 1, quantity: 2 },
  ],
}
const retired: CatalogBundleRow = {
  id: 11,
  name: 'Retired',
  price: 500,
  isActive: false,
  contents: [{ itemId: 2, quantity: 1 }],
}
const chipsBundle: CatalogBundleRow = {
  id: 12,
  name: 'Snack',
  price: 400,
  isActive: true,
  contents: [{ itemId: 3, quantity: 1 }],
}
const bundles = [menu, retired, chipsBundle]

const item = (id: number, quantity: number): RequestedOrderLine => ({
  kind: OrderLineKind.ITEM,
  id,
  quantity,
})
const bundle = (id: number, quantity: number): RequestedOrderLine => ({
  kind: OrderLineKind.BUNDLE,
  id,
  quantity,
})

const NOW = new Date('2026-12-27T20:00:00.000Z')
// No discount and no expected prices: the list prices, unchecked
const listPrices = { now: NOW, timeZone: 'UTC', discounts: [] }

const discount = (overrides: Partial<ActiveDiscount>): ActiveDiscount => ({
  id: 7,
  kind: DiscountKind.PERCENT,
  value: 20,
  startsAt: new Date('2026-12-27T00:00:00.000Z'),
  endsAt: new Date('2026-12-28T00:00:00.000Z'),
  dailyFrom: null,
  dailyUntil: null,
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
  ...overrides,
})

// The code an OrderError carries, so a spec tells the refusals apart
const codeOfRefusal = (place: () => unknown) => {
  try {
    place()
  } catch (error) {
    if (error instanceof OrderError) {
      return error.code
    }

    throw error
  }

  return undefined
}

describe('mergeLines', () => {
  it('sums the quantities of the same kind and id, in the order first seen', () => {
    expect(mergeLines([item(1, 2), bundle(10, 1), item(1, 1)])).toEqual([
      item(1, 3),
      bundle(10, 1),
    ])
  })

  it('keeps an item and a bundle of the same id apart', () => {
    expect(mergeLines([item(10, 1), bundle(10, 1)])).toEqual([
      item(10, 1),
      bundle(10, 1),
    ])
  })

  it('does not change the lines it is given', () => {
    const lines = [item(1, 2), item(1, 1)]

    mergeLines(lines)

    expect(lines).toEqual([item(1, 2), item(1, 1)])
  })
})

describe('priceOrder', () => {
  it('prices the lines and counts the demand per item', () => {
    const priced = priceOrder(
      [item(1, 2), bundle(10, 1)],
      items,
      bundles,
      listPrices,
    )

    expect(priced.lines).toEqual([
      {
        itemId: 1,
        itemGroupId: null,
        name: 'Cola',
        price: 250,
        listPrice: 250,
        discountId: null,
        quantity: 2,
        contents: null,
      },
      {
        itemId: null,
        itemGroupId: 10,
        name: 'Menu',
        price: 1000,
        listPrice: 1000,
        discountId: null,
        quantity: 1,
        contents: [
          { itemId: 2, name: 'Pizza', quantity: 1 },
          { itemId: 1, name: 'Cola', quantity: 2 },
        ],
      },
    ])
    expect(priced.demand).toEqual(
      new Map([
        [1, 4],
        [2, 1],
      ]),
    )
  })

  it('merges the lines of the same item before it prices them', () => {
    const priced = priceOrder(
      [item(2, 1), item(2, 2)],
      items,
      bundles,
      listPrices,
    )

    expect(priced.lines).toHaveLength(1)
    expect(priced.lines[0].quantity).toBe(3)
  })

  it.each([
    ['an inactive item', item(3, 1)],
    ['an item that does not exist', item(99, 1)],
    ['a bundle that does not exist', bundle(99, 1)],
    ['an inactive bundle', bundle(11, 1)],
  ])('refuses %s as unavailable', (_name, line) => {
    expect(
      codeOfRefusal(() => priceOrder([line], items, bundles, listPrices)),
    ).toBe(ErrorCodes.orderItemUnavailable)
  })

  it('refuses an unavailable line even when another line is out of stock', () => {
    expect(
      codeOfRefusal(() =>
        priceOrder([item(1, 6), item(99, 1)], items, bundles, listPrices),
      ),
    ).toBe(ErrorCodes.orderItemUnavailable)
  })

  it.each([
    ['more of an item than its stock', [item(1, 6)]],
    [
      'an item and bundles that together pass its stock',
      [item(1, 2), bundle(10, 2)],
    ],
  ])('refuses %s as out of stock', (_name, lines) => {
    expect(
      codeOfRefusal(() => priceOrder(lines, items, bundles, listPrices)),
    ).toBe(ErrorCodes.orderOutOfStock)
  })

  it('accepts a demand that equals the stock', () => {
    const priced = priceOrder(
      [item(1, 1), bundle(10, 2)],
      items,
      bundles,
      listPrices,
    )

    expect(priced.demand.get(1)).toBe(5)
  })

  it.each([
    ['an item', [item(2, 20), item(2, 1)]],
    ['a bundle', [bundle(10, 15), bundle(10, 6)]],
  ])('refuses the merged lines of %s above the line cap', (_name, lines) => {
    expect(
      codeOfRefusal(() => priceOrder(lines, items, bundles, listPrices)),
    ).toBe(ErrorCodes.orderLineTooLarge)
  })

  it('accepts merged lines that reach the line cap', () => {
    const priced = priceOrder(
      [item(2, 12), item(2, 8)],
      items,
      bundles,
      listPrices,
    )

    expect(priced.lines[0].quantity).toBe(20)
  })

  it('counts the lines of one item merged against its stock', () => {
    expect(
      codeOfRefusal(() =>
        priceOrder([item(1, 3), item(1, 3)], items, bundles, listPrices),
      ),
    ).toBe(ErrorCodes.orderOutOfStock)
  })

  it('does not limit an item without a stock', () => {
    const priced = priceOrder([item(2, 20)], items, bundles, listPrices)

    expect(priced.demand.get(2)).toBe(20)
  })

  it('refuses a bundle holding an inactive item that is sold out as out of stock', () => {
    expect(
      codeOfRefusal(() =>
        priceOrder([bundle(12, 1)], items, bundles, listPrices),
      ),
    ).toBe(ErrorCodes.orderOutOfStock)
  })

  it('does not refuse a bundle for an inactive item that has stock to give', () => {
    const switchedOff = { ...pizza, isActive: false }

    const priced = priceOrder(
      [bundle(10, 1)],
      [cola, switchedOff],
      bundles,
      listPrices,
    )

    expect(priced.lines[0].contents).toEqual([
      { itemId: 2, name: 'Pizza', quantity: 1 },
      { itemId: 1, name: 'Cola', quantity: 2 },
    ])
  })

  it('stores the list price and the price paid', () => {
    const priced = priceOrder(
      [item(1, 2), bundle(10, 1), item(2, 1)],
      items,
      bundles,
      {
        ...listPrices,
        discounts: [
          discount({}),
          discount({
            id: 8,
            kind: DiscountKind.FIXED_PRICE,
            value: 900,
            targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: 10 }],
          }),
        ],
      },
    )

    expect(
      priced.lines.map(({ price, listPrice, discountId }) => ({
        price,
        listPrice,
        discountId,
      })),
    ).toEqual([
      { price: 200, listPrice: 250, discountId: 7 },
      { price: 900, listPrice: 1000, discountId: 8 },
      { price: 800, listPrice: 800, discountId: null },
    ])
  })

  it('leaves a bundle holding a tagged item at its list price under a tag discount', () => {
    const priced = priceOrder([item(1, 1), bundle(10, 1)], items, bundles, {
      ...listPrices,
      discounts: [
        discount({
          targets: [{ kind: DiscountTargetKind.ITEM_TAG, targetId: 3 }],
        }),
      ],
    })

    expect(priced.lines[0]).toMatchObject({ price: 200, discountId: 7 })
    expect(priced.lines[1]).toMatchObject({
      price: 1000,
      listPrice: 1000,
      discountId: null,
    })
  })

  it('applies no discount outside its time', () => {
    const priced = priceOrder([item(1, 1)], items, bundles, {
      ...listPrices,
      discounts: [discount({ startsAt: new Date('2026-12-27T21:00:00.000Z') })],
    })

    expect(priced.lines[0]).toMatchObject({ price: 250, discountId: null })
  })

  it('takes the prices the client expected', () => {
    const priced = priceOrder([item(1, 1), bundle(10, 1)], items, bundles, {
      ...listPrices,
      discounts: [discount({})],
      expectedPrices: { 'item:1': 200, 'itemGroup:10': 1000 },
    })

    expect(priced.lines.map(({ price }) => price)).toEqual([200, 1000])
  })

  it.each([
    ['a different price', { 'item:1': 250, 'itemGroup:10': 1000 }],
    ['a missing price', { 'item:1': 200 }],
    [
      'the price of an item under the key of a bundle',
      { 'itemGroup:1': 200, 'itemGroup:10': 1000 },
    ],
  ])('refuses %s with orderPriceChanged', (_name, expectedPrices) => {
    expect(
      codeOfRefusal(() =>
        priceOrder([item(1, 1), bundle(10, 1)], items, bundles, {
          ...listPrices,
          discounts: [discount({})],
          expectedPrices,
        }),
      ),
    ).toBe(ErrorCodes.orderPriceChanged)
  })

  it('refuses an unavailable line before a changed price, and a changed price before a short stock', () => {
    const changed = { ...listPrices, expectedPrices: { 'item:1': 1 } }

    expect(
      codeOfRefusal(() =>
        priceOrder([item(1, 1), item(99, 1)], items, bundles, changed),
      ),
    ).toBe(ErrorCodes.orderItemUnavailable)
    expect(
      codeOfRefusal(() => priceOrder([item(1, 6)], items, bundles, changed)),
    ).toBe(ErrorCodes.orderPriceChanged)
  })

  it('refuses a bundle holding an item the rows do not hold as unavailable', () => {
    expect(
      codeOfRefusal(() =>
        priceOrder([bundle(10, 1)], [cola], bundles, listPrices),
      ),
    ).toBe(ErrorCodes.orderItemUnavailable)
  })
})

describe('stockToReturn', () => {
  it('gives back direct lines by item and bundle lines through their contents', () => {
    const lines: StoredLine[] = [
      { itemId: 1, name: 'Cola', quantity: 2, contents: null },
      {
        itemId: null,
        name: 'Menu',
        quantity: 3,
        contents: [
          { itemId: 2, name: 'Pizza', quantity: 1 },
          { itemId: 1, name: 'Cola', quantity: 2 },
        ],
      },
      { itemId: null, name: 'Mate', quantity: 4, contents: null },
    ]

    expect(stockToReturn(lines)).toEqual(
      new Map([
        [1, 8],
        [2, 3],
      ]),
    )
  })

  it('is empty for no lines', () => {
    expect(stockToReturn([])).toEqual(new Map())
  })
})

describe('bundleTags', () => {
  it('keeps a diet every item has', () => {
    expect(bundleTags([[2], [2, 11]])).toEqual([2, 11])
  })

  it('drops a diet one item lacks', () => {
    expect(bundleTags([[1], []])).toEqual([])
  })

  it('counts a vegan item as vegetarian', () => {
    expect(bundleTags([[2], [1]])).toEqual([1])
  })

  it('takes an allergen or content any item has', () => {
    expect(bundleTags([[3], [5, 11]])).toEqual([3, 5, 11])
  })

  it('has no tags without items', () => {
    expect(bundleTags([])).toEqual([])
  })

  it('drops an id that is no tag', () => {
    expect(bundleTags([[99, 3]])).toEqual([3])
  })

  it('names only vegan for a bundle of vegan items, as vegan implies vegetarian', () => {
    expect(bundleTags([[2], [2]])).toEqual([2])
  })
})

describe('bundleAvailability', () => {
  it('is the least number of bundles the limited items allow', () => {
    expect(
      bundleAvailability([
        { quantity: 2, stock: 5 },
        { quantity: 1, stock: null },
      ]),
    ).toBe(2)
    expect(
      bundleAvailability([
        { quantity: 2, stock: 5 },
        { quantity: 3, stock: 3 },
      ]),
    ).toBe(1)
  })

  it('is null when every item is unlimited', () => {
    expect(
      bundleAvailability([
        { quantity: 2, stock: null },
        { quantity: 1, stock: null },
      ]),
    ).toBeNull()
  })

  it('is 0 when an item is sold out', () => {
    expect(
      bundleAvailability([
        { quantity: 1, stock: 0 },
        { quantity: 1, stock: null },
      ]),
    ).toBe(0)
  })
})

describe('itemTotals', () => {
  const menuContents = [
    { itemId: 2, name: 'Pizza', quantity: 1 },
    { itemId: 1, name: 'Cola', quantity: 2 },
  ]

  it('counts a bundle as its contents and ignores the rejected and canceled lines', () => {
    const totals = itemTotals([
      {
        itemId: 1,
        name: 'Cola',
        quantity: 2,
        contents: null,
        status: OrderStatus.ORDERED,
      },
      {
        itemId: null,
        name: 'Menu',
        quantity: 1,
        contents: menuContents,
        status: OrderStatus.READY,
      },
      {
        itemId: 1,
        name: 'Cola',
        quantity: 5,
        contents: null,
        status: OrderStatus.CANCELED,
      },
      {
        itemId: 1,
        name: 'Cola',
        quantity: 7,
        contents: null,
        status: OrderStatus.REJECTED,
      },
    ])

    expect(totals).toEqual([
      { itemId: 1, name: 'Cola', ordered: 2, ready: 2, done: 0 },
      { itemId: 2, name: 'Pizza', ordered: 0, ready: 1, done: 0 },
    ])
  })

  it('counts the done lines', () => {
    const totals = itemTotals([
      {
        itemId: 2,
        name: 'Pizza',
        quantity: 3,
        contents: null,
        status: OrderStatus.DONE,
      },
    ])

    expect(totals).toEqual([
      { itemId: 2, name: 'Pizza', ordered: 0, ready: 0, done: 3 },
    ])
  })

  it('groups a line without an item by its name', () => {
    const totals = itemTotals([
      {
        itemId: null,
        name: 'Mate',
        quantity: 2,
        contents: null,
        status: OrderStatus.ORDERED,
      },
      {
        itemId: null,
        name: 'Mate',
        quantity: 1,
        contents: null,
        status: OrderStatus.DONE,
      },
    ])

    expect(totals).toEqual([
      { itemId: null, name: 'Mate', ordered: 2, ready: 0, done: 1 },
    ])
  })

  it('sorts the totals by name', () => {
    const totals = itemTotals(
      ['Pizza', 'Cola', 'Mate'].map((name, index) => ({
        itemId: index + 1,
        name,
        quantity: 1,
        contents: null,
        status: OrderStatus.ORDERED,
      })),
    )

    expect(totals.map((total) => total.name)).toEqual(['Cola', 'Mate', 'Pizza'])
  })

  it('is empty for no lines', () => {
    expect(itemTotals([])).toEqual([])
  })
})

describe('restockQuantity', () => {
  const window = {
    start: new Date('2026-11-27T00:00:00Z'),
    end: new Date('2026-11-30T00:00:00Z'),
  }
  const midParty = new Date('2026-11-28T00:00:00Z')

  it('projects the sales rate over the hours left', () => {
    expect(
      restockQuantity({ stock: 4, minStock: 10, sold: 48 }, window, midParty),
    ).toBe(92)
  })

  it('falls back to the minimum before the start, after the end and without a window', () => {
    const shortItem = { stock: 4, minStock: 10, sold: 48 }

    expect(
      restockQuantity(shortItem, window, new Date('2026-11-26T00:00:00Z')),
    ).toBe(6)
    expect(
      restockQuantity(shortItem, window, new Date('2026-11-30T00:00:00Z')),
    ).toBe(6)
    expect(restockQuantity(shortItem, null, midParty)).toBe(6)
  })

  it('falls back to the minimum when nothing was sold', () => {
    expect(
      restockQuantity({ stock: 4, minStock: 10, sold: 0 }, window, midParty),
    ).toBe(6)
  })

  it('falls back to the minimum when the stock covers the projected need', () => {
    expect(
      restockQuantity({ stock: 4, minStock: 10, sold: 1 }, window, midParty),
    ).toBe(6)
  })
})

describe('isNewShortage', () => {
  it('alerts when the stock falls below the minimum for the first time', () => {
    expect(isNewShortage({ minStock: 5, restockAlertedAt: null }, 4)).toBe(true)
  })

  it.each([
    [
      'the stock stays at the minimum',
      { minStock: 5, restockAlertedAt: null },
      5,
    ],
    ['the item has no minimum', { minStock: null, restockAlertedAt: null }, 0],
    [
      'the item was flagged already',
      { minStock: 5, restockAlertedAt: new Date('2026-12-01T10:00:00Z') },
      1,
    ],
  ])('stays quiet when %s', (_name, stockedItem, left) => {
    expect(isNewShortage(stockedItem, left)).toBe(false)
  })
})

describe('groupLinesByOrder', () => {
  const row = (
    orderId: number,
    id: number,
    contents: StoredLine['contents'],
  ) => ({
    orderId,
    id,
    itemId: contents ? null : 1,
    itemGroupId: contents ? 10 : null,
    name: `line${id}`,
    price: 100,
    quantity: 1,
    contents,
  })

  it('groups the lines per order in the given order and tells their kind', () => {
    const grouped = groupLinesByOrder([
      row(1, 1, null),
      row(2, 2, null),
      row(1, 3, [{ itemId: 1, name: 'Cola', quantity: 2 }]),
    ])

    expect(grouped.get(1)?.map((line) => [line.id, line.kind])).toEqual([
      [1, OrderLineKind.ITEM],
      [3, OrderLineKind.BUNDLE],
    ])
    expect(grouped.get(2)).toHaveLength(1)
    expect(grouped.get(1)?.[0]).not.toHaveProperty('orderId')
  })
})

describe('searchedOrderId', () => {
  it.each([
    ['12', 12],
    ['#12', 12],
    ['#', undefined],
    ['12a', undefined],
    ['Cola', undefined],
    ['1234567890', undefined],
  ])('reads %s as %s', (text, id) => {
    expect(searchedOrderId(text)).toBe(id)
  })
})

describe('bundleLinesAsItems', () => {
  it('splits a bundle line into its items and keeps only the ids that still exist', () => {
    const lines = bundleLinesAsItems(
      [
        {
          status: OrderStatus.DONE,
          itemId: null,
          name: 'Menu',
          quantity: 2,
          contents: [
            { itemId: 1, name: 'Cola', quantity: 1 },
            { itemId: 7, name: 'Gone', quantity: 3 },
          ],
        },
        {
          status: OrderStatus.ORDERED,
          itemId: 1,
          name: 'Cola',
          quantity: 1,
          contents: null,
        },
      ],
      new Set([1]),
    )

    expect(lines).toEqual([
      {
        status: OrderStatus.DONE,
        itemId: 1,
        name: 'Cola',
        quantity: 2,
        contents: null,
      },
      {
        status: OrderStatus.DONE,
        itemId: null,
        name: 'Gone',
        quantity: 6,
        contents: null,
      },
      {
        status: OrderStatus.ORDERED,
        itemId: 1,
        name: 'Cola',
        quantity: 1,
        contents: null,
      },
    ])
  })
})
