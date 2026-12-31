import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import OrdersRepository from '../../../db/repository/Orders'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import OrderError from '../../../services/orders/OrderError'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import statusRoute from './status.route'

const setStatus = async (
  status: string = OrderStatus.READY,
  url = '/tournaments/4/status',
) =>
  await injectAs(statusRoute, {
    method: 'PUT',
    url,
    payload: { status },
  })

describe('PUT /admin/orders/:id/status', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(statusRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersAdminUpdate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should move the order to the status as the staff user who asks', async () => {
    const updateStatusMock = vi
      .spyOn(OrdersRepository.prototype, 'updateStatus')
      .mockResolvedValue()

    const response = await setStatus(OrderStatus.READY)

    expect(response.statusCode).toBe(200)
    expect(updateStatusMock).toHaveBeenCalledExactlyOnceWith(
      4,
      OrderStatus.READY,
      expect.any(Date),
      ATTENDEE.userId,
    )
  })

  it('should answer 404 for an unknown order', async () => {
    vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockRejectedValue(
      new OrderError(ErrorCodes.notFound),
    )

    const response = await setStatus()

    expect(response.statusCode).toBe(404)
  })

  it('should answer with the code of a change the order does not allow', async () => {
    vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockRejectedValue(
      new OrderError(ErrorCodes.orderStatusInvalid),
    )

    const response = await setStatus(OrderStatus.CANCELED)

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('orderStatusInvalid')
  })

  it('should reject an unknown status', async () => {
    const updateStatusMock = vi.spyOn(
      OrdersRepository.prototype,
      'updateStatus',
    )

    const response = await setStatus('lost')

    expect(response.statusCode).toBe(400)
    expect(updateStatusMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateStatusMock = vi.spyOn(
      OrdersRepository.prototype,
      'updateStatus',
    )

    const response = await setStatus(
      OrderStatus.READY,
      '/tournaments/abc/status',
    )

    expect(response.statusCode).toBe(400)
    expect(updateStatusMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const updateStatusMock = vi.spyOn(
      OrdersRepository.prototype,
      'updateStatus',
    )

    const response = await injectAs(
      statusRoute,
      {
        method: 'PUT',
        url: '/tournaments/4/status',
        payload: { status: OrderStatus.READY },
      },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(updateStatusMock).not.toHaveBeenCalled()
  })
})
