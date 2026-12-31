import { describe, expect, it, vi } from 'vitest'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import OrderCatalogRepository from '../../../db/repository/OrderCatalog'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import catalogRoute from './catalog.route'

const offer: OrderCatalogPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: 'Eiskalt',
      price: 250,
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
      available: null,
      imagePath: null,
      contents: [{ itemId: 1, name: 'Cola', quantity: 1 }],
      tagIds: [1],
    },
  ],
  paymentMethods: [{ id: 3, name: 'Bar', kind: PaymentMethodKind.MANUAL }],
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

    const response = await injectAs(
      catalogRoute,
      { method: 'GET', url: '/tournaments/catalog' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(offer)
    expect(findOfferMock).toHaveBeenCalledOnce()
  })
})
