import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import OrdersRepository from '../../../db/repository/Orders'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import OrderError from '../../../services/orders/OrderError'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import statusRoute from './status.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setStatus = async (
  status: string = OrderStatus.READY,
  url = '/tournaments/4/status',
  prepare?: Parameters<typeof injectAs>[4],
) =>
  await injectAs(
    statusRoute,
    { method: 'PUT', url, payload: { status } },
    ATTENDEE,
    undefined,
    prepare,
  )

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
      .mockResolvedValue(OrderStatus.ORDERED)
    vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(9)
    vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)

    const response = await setStatus(OrderStatus.READY)

    expect(response.statusCode).toBe(200)
    expect(updateStatusMock).toHaveBeenCalledExactlyOnceWith(
      4,
      OrderStatus.READY,
      expect.any(Date),
      ATTENDEE.userId,
    )
  })

  it('audits the status from and to', async () => {
    vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockResolvedValue(
      OrderStatus.ORDERED,
    )
    vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(9)
    vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await setStatus(OrderStatus.READY, undefined, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]?.change).toEqual({
      status: { from: OrderStatus.ORDERED, to: OrderStatus.READY },
    })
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
    expect(response.json<ErrorBody>().code).toBe('orderStatusInvalid')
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
  describe('notifications', () => {
    const mockOrder = () => {
      vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockResolvedValue(
        OrderStatus.ORDERED,
      )
      vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(9)
      return vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    }

    it.each([
      [OrderStatus.READY, NotificationKey.ORDER_READY],
      [OrderStatus.REJECTED, NotificationKey.ORDER_REJECTED],
    ])(
      'should tell the owner of the order about the status %s',
      async (status, key) => {
        const notifyMock = mockOrder()

        const response = await setStatus(status)

        expect(response.statusCode).toBe(200)
        expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
          [9],
          key,
          { order: '4' },
          ATTENDEE.userId,
        )
      },
    )

    it.each([OrderStatus.DONE, OrderStatus.CANCELED, OrderStatus.ORDERED])(
      'should tell nobody about the status %s',
      async (status) => {
        const notifyMock = mockOrder()

        await setStatus(status)

        expect(notifyMock).not.toHaveBeenCalled()
      },
    )

    it('should tell nobody when the status is refused', async () => {
      const notifyMock = mockOrder()
      vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockRejectedValue(
        new OrderError(ErrorCodes.orderStatusInvalid),
      )

      await setStatus(OrderStatus.READY)

      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should still answer 200 when the owner lookup fails', async () => {
      const notifyMock = mockOrder()
      vi.spyOn(OrdersRepository.prototype, 'findOwner').mockRejectedValue(
        new Error('database gone'),
      )

      const response = await setStatus(OrderStatus.READY)

      expect(response.statusCode).toBe(200)
      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should reach nobody for an order without an owner', async () => {
      const notifyMock = mockOrder()
      vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(null)

      const response = await setStatus(OrderStatus.READY)

      expect(response.statusCode).toBe(200)
      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [null],
        NotificationKey.ORDER_READY,
        { order: '4' },
        ATTENDEE.userId,
      )
    })
  })
})
