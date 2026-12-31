import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import OrderError from '../../../../services/orders/OrderError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import removePaymentMethodRoute from './removePaymentMethod.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const remove = async (url = '/tournaments/payment-methods/3') =>
  await injectAs(removePaymentMethodRoute, { method: 'DELETE', url })

describe('DELETE /admin/orders/catalog/payment-methods/:id', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(removePaymentMethodRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should remove the payment method', async () => {
    const removeMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'removePaymentMethod')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should answer 404 for an unknown payment method', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'removePaymentMethod',
    ).mockResolvedValue(false)

    const response = await remove()

    expect(response.statusCode).toBe(404)
  })

  it('should answer with the code of a payment method that orders use', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'removePaymentMethod',
    ).mockRejectedValue(new OrderError(ErrorCodes.orderPaymentMethodInUse))

    const response = await remove()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('orderPaymentMethodInUse')
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'removePaymentMethod',
    )

    const response = await remove('/tournaments/payment-methods/abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
