import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import OrderError from '../../../../services/orders/OrderError'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import editItemRoute from './editItem.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const item = {
  name: 'Cola',
  description: 'Eiskalt',
  price: 250,
  stock: 12,
  minStock: null,
  isActive: true,
  tagIds: [],
}
const body = { ...item, loadedStock: 10 }

const edit = async (payload: object = body, url = '/tournaments/items/5') =>
  await injectAs(editItemRoute, { method: 'PUT', url, payload })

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
      ...body,
      name: '  Cola ',
      description: ' Eiskalt\n',
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(5, item, 10)
  })

  it.each([0, null])('should hand the stock %s on as it is', async (stock) => {
    const updateMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'updateItem')
      .mockResolvedValue(true)

    const response = await edit({ ...body, stock })

    expect(response.statusCode).toBe(200)
    expect(updateMock.mock.calls[0][1].stock).toBe(stock)
  })

  it.each([0, null])(
    'should hand the loaded stock %s on as it is',
    async (loadedStock) => {
      const updateMock = vi
        .spyOn(OrderCatalogRepository.prototype, 'updateItem')
        .mockResolvedValue(true)

      const response = await edit({ ...body, loadedStock })

      expect(response.statusCode).toBe(200)
      expect(updateMock.mock.calls[0][2]).toBe(loadedStock)
    },
  )

  it('should hand the tags on', async () => {
    const updateMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'updateItem')
      .mockResolvedValue(true)

    const response = await edit({ ...body, tagIds: [2, 11] })

    expect(response.statusCode).toBe(200)
    expect(updateMock.mock.calls[0][1].tagIds).toEqual([2, 11])
  })

  it.each([[[0]], [[19]], [[1, 1]], ['vegan']])(
    'should refuse the tags %j with 400',
    async (tagIds) => {
      const updateMock = vi.spyOn(
        OrderCatalogRepository.prototype,
        'updateItem',
      )

      const response = await edit({ ...body, tagIds })

      expect(response.statusCode).toBe(400)
      expect(updateMock).not.toHaveBeenCalled()
    },
  )

  it('should answer 409 once the stock changed since it was loaded', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'updateItem').mockRejectedValue(
      new OrderError(ErrorCodes.orderItemStockChanged),
    )

    const response = await edit()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.orderItemStockChanged,
    )
  })

  it('should answer 404 for an unknown item', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'updateItem').mockResolvedValue(
      false,
    )

    const response = await edit()

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['a negative price', { ...body, price: -1 }],
    ['a price above 100000 cents', { ...body, price: 100_001 }],
    ['a name of whitespace', { ...body, name: '   ' }],
    ['a negative stock', { ...body, stock: -1 }],
    ['a missing loaded stock', item],
    ['no tags', { ...body, tagIds: undefined }],
  ])('should reject %s', async (_name, payload) => {
    const updateMock = vi.spyOn(OrderCatalogRepository.prototype, 'updateItem')

    const response = await edit(payload)

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(OrderCatalogRepository.prototype, 'updateItem')

    const response = await edit(body, '/tournaments/items/abc')

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
