import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import OrderError from '../../../../services/orders/OrderError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import createBundleRoute from './createBundle.route'

const bundle = {
  name: 'Pizza und Cola',
  description: 'Für den kleinen Hunger',
  price: 800,
  isActive: true,
  contents: [
    { itemId: 1, quantity: 1 },
    { itemId: 2, quantity: 2 },
  ],
}

const create = async (body: object = bundle) =>
  await injectAs(createBundleRoute, {
    method: 'POST',
    url: '/tournaments/bundles',
    payload: body,
  })

describe('POST /admin/orders/catalog/bundles', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(createBundleRoute)).toEqual([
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

  it('should create the bundle with a trimmed name and description', async () => {
    const createMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'createBundle')
      .mockResolvedValue({ id: 9 })

    const response = await create({
      ...bundle,
      name: '  Pizza und Cola ',
      description: ' Für den kleinen Hunger\n',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledWith(bundle)
  })

  it('should answer 404 for an item the repository does not find', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'createBundle',
    ).mockRejectedValue(new OrderError(ErrorCodes.notFound))

    const response = await create()

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['no contents', { ...bundle, contents: [] }],
    [
      'more than 20 contents',
      {
        ...bundle,
        contents: Array.from({ length: 21 }, (_, index) => ({
          itemId: index + 1,
          quantity: 1,
        })),
      },
    ],
    [
      'a content of quantity 0',
      { ...bundle, contents: [{ itemId: 1, quantity: 0 }] },
    ],
    [
      'a content of quantity 21',
      { ...bundle, contents: [{ itemId: 1, quantity: 21 }] },
    ],
    [
      'a content without an item',
      { ...bundle, contents: [{ itemId: 0, quantity: 1 }] },
    ],
    ['a negative price', { ...bundle, price: -1 }],
    ['a price above 100000 cents', { ...bundle, price: 100_001 }],
    ['an empty name', { ...bundle, name: '' }],
    ['a name of whitespace', { ...bundle, name: '   ' }],
  ])('should reject %s', async (_name, body) => {
    const createMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'createBundle',
    )

    const response = await create(body)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
