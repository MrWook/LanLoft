import { describe, expect, it, vi } from 'vitest'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const catalog: AdminOrderCatalogPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: 'Eiskalt',
      price: 250,
      stock: 0,
      minStock: null,
      restockAlertedAt: null,
      imagePath: '/images/cola.png',
      isActive: false,
      tagIds: [1, 2],
    },
  ],
  bundles: [
    {
      id: 2,
      name: 'Pizza und Cola',
      description: '',
      price: 800,
      imagePath: null,
      isActive: true,
      contents: [{ itemId: 1, name: 'Cola', quantity: 1 }],
    },
  ],
  paymentMethods: [
    { id: 3, name: 'Bar', isActive: true, kind: PaymentMethodKind.MANUAL },
  ],
}

describe('GET /admin/orders/catalog', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersCatalogList', isPermissionNeeded: true },
    })
  })

  it('should list the whole catalog, what is switched off and sold out included', async () => {
    const findAllMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'findAll')
      .mockResolvedValue(catalog)

    const response = await injectAs(listRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(catalog)
    expect(findAllMock).toHaveBeenCalledOnce()
  })
})
