import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import createItemRoute from './createItem.route'

const item = {
  name: 'Cola',
  description: 'Eiskalt',
  price: 250,
  stock: 12,
  minStock: null,
  isActive: true,
  tagIds: [],
}

const create = async (body: object = item) =>
  await injectAs(createItemRoute, {
    method: 'POST',
    url: '/tournaments/items',
    payload: body,
  })

describe('POST /admin/orders/catalog/items', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(createItemRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should create the item with a trimmed name and description', async () => {
    const createMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'createItem')
      .mockResolvedValue({ id: 9 })

    const response = await create({
      ...item,
      name: '  Cola ',
      description: ' Eiskalt\n',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledWith(item)
  })

  it('should hand the tags on', async () => {
    const createMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'createItem')
      .mockResolvedValue({ id: 9 })

    const response = await create({ ...item, tagIds: [2, 11] })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith({ ...item, tagIds: [2, 11] })
  })

  it.each([[[0]], [[19]], [[1, 1]], ['vegan']])(
    'should refuse the tags %j with 400',
    async (tagIds) => {
      const createMock = vi.spyOn(
        OrderCatalogRepository.prototype,
        'createItem',
      )

      const response = await create({ ...item, tagIds })

      expect(response.statusCode).toBe(400)
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  // Review focus 4: the admin enters stock 0 and the item is sold out, an empty stock field is unlimited
  it.each([0, null, 100_000])(
    'should hand the stock %s on as it is',
    async (stock) => {
      const createMock = vi
        .spyOn(OrderCatalogRepository.prototype, 'createItem')
        .mockResolvedValue({ id: 9 })

      const response = await create({ ...item, stock })

      expect(response.statusCode).toBe(200)
      expect(createMock).toHaveBeenCalledOnce()
      expect(createMock.mock.calls[0][0].stock).toBe(stock)
    },
  )

  it.each([
    ['a negative price', { ...item, price: -1 }],
    ['a price above 100000 cents', { ...item, price: 100_001 }],
    ['a price that is not a whole number of cents', { ...item, price: 2.5 }],
    ['an empty name', { ...item, name: '' }],
    ['a name of whitespace', { ...item, name: '   ' }],
    ['a name that is too long', { ...item, name: 'x'.repeat(192) }],
    [
      'a description that is too long',
      { ...item, description: 'x'.repeat(1001) },
    ],
    ['a negative stock', { ...item, stock: -1 }],
    ['a stock above 100000', { ...item, stock: 100_001 }],
    ['no stock', { name: 'Cola', description: '', price: 250, isActive: true }],
    ['no active flag', { ...item, isActive: undefined }],
    ['no tags', { ...item, tagIds: undefined }],
  ])('should reject %s', async (_name, body) => {
    const createMock = vi.spyOn(OrderCatalogRepository.prototype, 'createItem')

    const response = await create(body)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
