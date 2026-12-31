import { describe, expect, it, vi } from 'vitest'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import editPaymentMethodRoute from './editPaymentMethod.route'

const method = {
  name: 'Bar',
  isActive: false,
  kind: PaymentMethodKind.BALANCE,
}

const edit = async (
  body: object = method,
  url = '/tournaments/payment-methods/3',
) =>
  await injectAs(editPaymentMethodRoute, {
    method: 'PUT',
    url,
    payload: body,
  })

describe('PUT /admin/orders/catalog/payment-methods/:id', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(editPaymentMethodRoute)).toEqual([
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

  it('should update the payment method with a trimmed name', async () => {
    const updateMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'updatePaymentMethod')
      .mockResolvedValue(true)

    const response = await edit({ ...method, name: '  Bar ' })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(3, method)
  })

  it('should answer 404 for an unknown payment method', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'updatePaymentMethod',
    ).mockResolvedValue(false)

    const response = await edit()

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['an empty name', { ...method, name: '' }],
    ['a name of whitespace', { ...method, name: '   ' }],
    ['no kind', { name: 'Bar', isActive: false }],
    ['an unknown kind', { ...method, kind: 'cheque' }],
  ])('should reject %s', async (_name, body) => {
    const updateMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'updatePaymentMethod',
    )

    const response = await edit(body)

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'updatePaymentMethod',
    )

    const response = await edit(method, '/tournaments/payment-methods/abc')

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
