import { describe, expect, it, vi } from 'vitest'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import createPaymentMethodRoute from './createPaymentMethod.route'

const method = {
  name: 'Bar',
  isActive: true,
  kind: PaymentMethodKind.MANUAL,
}

const create = async (body: object = method) =>
  await injectAs(createPaymentMethodRoute, {
    method: 'POST',
    url: '/tournaments/payment-methods',
    payload: body,
  })

describe('POST /admin/orders/catalog/payment-methods', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(createPaymentMethodRoute)).toEqual([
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

  it('should create the payment method with a trimmed name', async () => {
    const createMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'createPaymentMethod')
      .mockResolvedValue({ id: 9 })

    const response = await create({ ...method, name: '  Bar ' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledWith(method)
  })

  it('should create a payment method that is paid from the balance', async () => {
    const createMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'createPaymentMethod')
      .mockResolvedValue({ id: 9 })
    const balanceMethod = { ...method, kind: PaymentMethodKind.BALANCE }

    const response = await create(balanceMethod)

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(balanceMethod)
  })

  it.each([
    ['an empty name', { ...method, name: '' }],
    ['a name of whitespace', { ...method, name: '   ' }],
    ['a name that is too long', { ...method, name: 'x'.repeat(192) }],
    ['no active flag', { name: 'Bar', kind: PaymentMethodKind.MANUAL }],
    ['no kind', { name: 'Bar', isActive: true }],
    ['an unknown kind', { ...method, kind: 'cheque' }],
  ])('should reject %s', async (_name, body) => {
    const createMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'createPaymentMethod',
    )

    const response = await create(body)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
