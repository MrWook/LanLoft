import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import editItemRoute from './editItem.route'

const item = {
  name: 'Cola',
  description: 'Eiskalt',
  price: 250,
  stock: 12,
  minStock: null,
  isActive: true,
}

const edit = async (body: object = item, url = '/tournaments/items/5') =>
  await injectAs(editItemRoute, { method: 'PUT', url, payload: body })

describe('PUT /admin/orders/catalog/items/:id', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(editItemRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should update the item with a trimmed name and description', async () => {
    const updateMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'updateItem')
      .mockResolvedValue(true)

    const response = await edit({
      ...item,
      name: '  Cola ',
      description: ' Eiskalt\n',
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(5, item)
  })

  it.each([0, null])('should hand the stock %s on as it is', async (stock) => {
    const updateMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'updateItem')
      .mockResolvedValue(true)

    const response = await edit({ ...item, stock })

    expect(response.statusCode).toBe(200)
    expect(updateMock.mock.calls[0][1].stock).toBe(stock)
  })

  it('should answer 404 for an unknown item', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'updateItem').mockResolvedValue(
      false,
    )

    const response = await edit()

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['a negative price', { ...item, price: -1 }],
    ['a price above 100000 cents', { ...item, price: 100_001 }],
    ['a name of whitespace', { ...item, name: '   ' }],
    ['a negative stock', { ...item, stock: -1 }],
  ])('should reject %s', async (_name, body) => {
    const updateMock = vi.spyOn(OrderCatalogRepository.prototype, 'updateItem')

    const response = await edit(body)

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(OrderCatalogRepository.prototype, 'updateItem')

    const response = await edit(item, '/tournaments/items/abc')

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
