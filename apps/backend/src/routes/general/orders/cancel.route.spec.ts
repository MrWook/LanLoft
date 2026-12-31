import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrdersRepository from '../../../db/repository/Orders'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import OrderError from '../../../services/orders/OrderError'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import cancelRoute from './cancel.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const cancel = async (url = '/tournaments/4/cancel') =>
  await injectAs(cancelRoute, { method: 'PUT', url })

describe('PUT /general/orders/:id/cancel', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(cancelRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersUpdate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should cancel the order for the user who asks', async () => {
    const cancelMock = vi
      .spyOn(OrdersRepository.prototype, 'cancel')
      .mockResolvedValue()

    const response = await cancel()

    expect(response.statusCode).toBe(200)
    expect(cancelMock).toHaveBeenCalledExactlyOnceWith(
      4,
      ATTENDEE.userId,
      expect.any(Date),
    )
  })

  it('should answer 404 for an order that is not found or not the own one', async () => {
    vi.spyOn(OrdersRepository.prototype, 'cancel').mockRejectedValue(
      new OrderError(ErrorCodes.notFound),
    )

    const response = await cancel()

    expect(response.statusCode).toBe(404)
  })

  it('should answer with the code of an order that can no longer be canceled', async () => {
    vi.spyOn(OrdersRepository.prototype, 'cancel').mockRejectedValue(
      new OrderError(ErrorCodes.orderNotCancelable),
    )

    const response = await cancel()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('orderNotCancelable')
  })

  it('should reject a non-numeric id', async () => {
    const cancelMock = vi.spyOn(OrdersRepository.prototype, 'cancel')

    const response = await cancel('/tournaments/abc/cancel')

    expect(response.statusCode).toBe(400)
    expect(cancelMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const cancelMock = vi.spyOn(OrdersRepository.prototype, 'cancel')

    const response = await injectAs(
      cancelRoute,
      { method: 'PUT', url: '/tournaments/4/cancel' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(cancelMock).not.toHaveBeenCalled()
  })
})
