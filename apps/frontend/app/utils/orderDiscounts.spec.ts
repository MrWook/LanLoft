import { describe, expect, it } from 'vitest'
import {
  type Discount,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type {
  OfferBundle,
  OfferItem,
  OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import { withCurrentPrices } from './orderDiscounts'

const ZONE = 'Europe/Berlin'
const DURING = new Date('2026-12-05T12:00:00Z')
const AFTER = new Date('2026-12-06T12:00:00Z')

const caffeine: Discount = {
  id: 5,
  name: 'Caffeine hour',
  kind: DiscountKind.PERCENT,
  value: 50,
  startsAt: '2026-12-01T00:00:00.000Z',
  endsAt: '2026-12-06T00:00:00.000Z',
  dailyFrom: null,
  dailyUntil: null,
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM_TAG, targetId: 3 }],
}

const cola: OfferItem = {
  id: 1,
  name: 'Cola',
  description: '',
  price: 250,
  listPrice: 250,
  discountId: null,
  stock: null,
  imagePath: null,
  tagIds: [3],
}

const chips: OfferItem = {
  id: 2,
  name: 'Chips',
  description: '',
  price: 300,
  listPrice: 300,
  discountId: null,
  stock: null,
  imagePath: null,
  tagIds: [],
}

// The bundle's tags are those of its items, so it carries the tag of the cola
const menu: OfferBundle = {
  id: 1,
  name: 'Menu',
  description: '',
  price: 500,
  listPrice: 500,
  discountId: null,
  available: null,
  imagePath: null,
  tagIds: [3],
  contents: [
    { itemId: 1, name: 'Cola', quantity: 1 },
    { itemId: 2, name: 'Chips', quantity: 1 },
  ],
}

const catalog: OrderCatalogPayload = {
  items: [cola, chips],
  bundles: [menu],
  paymentMethods: [{ id: 1, name: 'Bar', kind: PaymentMethodKind.MANUAL }],
  discounts: [caffeine],
  serverNow: '',
}

describe('withCurrentPrices', () => {
  it('prices the tagged items and leaves a bundle holding one at its list price', () => {
    const current = withCurrentPrices(catalog, DURING, ZONE)

    expect(
      current.items.map(({ price, discountId }) => [price, discountId]),
    ).toEqual([
      [125, 5],
      [300, null],
    ])
    expect(current.bundles[0]).toMatchObject({ price: 500, discountId: null })
  })

  it('takes the list prices again once the discount ended', () => {
    const during = withCurrentPrices(catalog, DURING, ZONE)
    const after = withCurrentPrices(during, AFTER, ZONE)

    expect(after.items[0]).toMatchObject({ price: 250, discountId: null })
  })

  // The cards and the cart rows render from these entries, so an unchanged price keeps the entry it had
  it('keeps the entries whose price did not change', () => {
    const current = withCurrentPrices(catalog, DURING, ZONE)

    expect(current.items[0]).not.toBe(cola)
    expect(current.items[1]).toBe(chips)
    expect(current.bundles[0]).toBe(menu)
    // A tick that changes no price at all gives the same catalog back
    expect(withCurrentPrices(current, DURING, ZONE)).toBe(current)
  })
})
