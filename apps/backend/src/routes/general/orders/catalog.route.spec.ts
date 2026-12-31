import { describe, expect, it, vi } from 'vitest'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import OrderCatalogRepository from '../../../db/repository/OrderCatalog'
import SettingsRepository from '../../../db/repository/Settings'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import catalogRoute from './catalog.route'

const offer: Omit<OrderCatalogPayload, 'serverNow'> = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: 'Eiskalt',
      price: 200,
      listPrice: 250,
      discountId: 4,
      stock: 0,
      imagePath: '/images/cola.png',
      tagIds: [1],
    },
  ],
  bundles: [
    {
      id: 2,
      name: 'Pizza und Cola',
      description: '',
      price: 800,
      listPrice: 800,
      discountId: null,
      available: null,
      imagePath: null,
      contents: [{ itemId: 1, name: 'Cola', quantity: 1 }],
      tagIds: [1],
    },
  ],
  paymentMethods: [{ id: 3, name: 'Bar', kind: PaymentMethodKind.MANUAL }],
  discounts: [
    {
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
    },
  ],
}

describe('GET /general/orders/catalog', () => {
  it('should be public and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(catalogRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersCatalog', isPermissionNeeded: false },
    })
  })

  it('should answer the offer to a visitor who is not logged in', async () => {
    const findOfferMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'findOffer')
      .mockResolvedValue(offer)
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await injectAs(
      catalogRoute,
      { method: 'GET', url: '/tournaments/catalog' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      ...offer,
      serverNow: expect.any(String) as string,
    })
    expect(findOfferMock).toHaveBeenCalledOnce()
  })

  it('sends the moment it priced the offer at, so the shop reprices by the clock of the server', async () => {
    const findOfferMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'findOffer')
      .mockResolvedValue(offer)
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await injectAs(
      catalogRoute,
      { method: 'GET', url: '/tournaments/catalog' },
      null,
    )

    const [pricedAt] = findOfferMock.mock.calls[0]
    expect(response.json<OrderCatalogPayload>().serverNow).toBe(
      pricedAt.toISOString(),
    )
  })

  it('works the prices out in the time zone of the party', async () => {
    const findOfferMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'findOffer')
      .mockResolvedValue(offer)
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      { name: 'timeZone', value: 'America/New_York' },
    ])

    const response = await injectAs(
      catalogRoute,
      { method: 'GET', url: '/tournaments/catalog' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(findOfferMock).toHaveBeenCalledWith(
      expect.any(Date) as Date,
      'America/New_York',
    )
  })
})
