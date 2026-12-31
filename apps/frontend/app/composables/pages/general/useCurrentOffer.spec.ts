// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope, ref } from 'vue'
import {
  type Discount,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type {
  OfferItem,
  OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import pollInterval from '~/utils/pollInterval'
import useCurrentOffer from './useCurrentOffer'

// The happy hour starts at 18:00 UTC
const happyHour: Discount = {
  id: 4,
  name: 'Happy Hour',
  kind: DiscountKind.PERCENT,
  value: 20,
  startsAt: '2026-12-27T18:00:00.000Z',
  endsAt: '2026-12-28T02:00:00.000Z',
  dailyFrom: null,
  dailyUntil: null,
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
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
  tagIds: [],
}

const catalogAt = (serverNow: string): OrderCatalogPayload => ({
  items: [cola],
  bundles: [],
  paymentMethods: [],
  discounts: [happyHour],
  serverNow,
})

let scope: EffectScope

describe('useCurrentOffer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('prices by the clock of the server when the device is a minute behind', () => {
    // The device says 17:59:30 while the server already priced the offer at 18:00:30
    vi.setSystemTime(new Date('2026-12-27T17:59:30Z'))
    const catalog = ref(catalogAt('2026-12-27T18:00:30.000Z'))

    const offer = scope.run(() => useCurrentOffer(catalog))

    expect(offer?.value.items[0]).toMatchObject({ price: 200, discountId: 4 })
  })

  it('keeps the clock of the server as the device clock ticks on', async () => {
    // The device is a minute behind: its 17:59:00 is the server's 18:00:00 minus 2 s
    vi.setSystemTime(new Date('2026-12-27T17:58:58Z'))
    const catalog = ref(catalogAt('2026-12-27T17:59:58.000Z'))

    const offer = scope.run(() => useCurrentOffer(catalog))
    expect(offer?.value.items[0]).toMatchObject({ price: 250 })

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(offer?.value.items[0]).toMatchObject({ price: 200, discountId: 4 })
  })

  it('takes the offset again from an offer loaded later', () => {
    vi.setSystemTime(new Date('2026-12-27T17:59:30Z'))
    const catalog = ref(catalogAt('2026-12-27T17:59:30.000Z'))
    const offer = scope.run(() => useCurrentOffer(catalog))
    expect(offer?.value.items[0]).toMatchObject({ price: 250 })

    // The server's clock was corrected in between, it is a minute ahead now
    catalog.value = catalogAt('2026-12-27T18:00:30.000Z')

    expect(offer?.value.items[0]).toMatchObject({ price: 200, discountId: 4 })
  })

  it('goes by the device clock while no offer arrived', () => {
    vi.setSystemTime(new Date('2026-12-27T18:00:30Z'))
    const catalog = ref(catalogAt(''))

    const offer = scope.run(() => useCurrentOffer(catalog))

    expect(offer?.value.items[0]).toMatchObject({ price: 200, discountId: 4 })
  })
})
