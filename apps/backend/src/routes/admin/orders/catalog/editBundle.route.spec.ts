import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import OrderError from '../../../../services/orders/OrderError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import editBundleRoute from './editBundle.route'

const bundle = {
  name: 'Pizza und Cola',
  description: 'Für den kleinen Hunger',
  price: 800,
  isActive: true,
  contents: [{ itemId: 1, quantity: 2 }],
}

const edit = async (body: object = bundle, url = '/tournaments/bundles/4') =>
  await injectAs(editBundleRoute, { method: 'PUT', url, payload: body })

describe('PUT /admin/orders/catalog/bundles/:id', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(editBundleRoute)).toEqual([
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

  it('should update the bundle with a trimmed name and description', async () => {
    const updateMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'updateBundle')
      .mockResolvedValue(true)

    const response = await edit({
      ...bundle,
      name: '  Pizza und Cola ',
      description: ' Für den kleinen Hunger\n',
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(4, bundle)
  })

  it('should answer 404 for an unknown bundle', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'updateBundle',
    ).mockResolvedValue(false)

    const response = await edit()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 404 for an item the repository does not find', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'updateBundle',
    ).mockRejectedValue(new OrderError(ErrorCodes.notFound))

    const response = await edit()

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['no contents', { ...bundle, contents: [] }],
    ['a name of whitespace', { ...bundle, name: '   ' }],
    ['a price above 100000 cents', { ...bundle, price: 100_001 }],
  ])('should reject %s', async (_name, body) => {
    const updateMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'updateBundle',
    )

    const response = await edit(body)

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'updateBundle',
    )

    const response = await edit(bundle, '/tournaments/bundles/abc')

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
