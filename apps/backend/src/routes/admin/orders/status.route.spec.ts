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
import { orderMoney } from '~/tests/orders/fixtures'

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
      .mockResolvedValue({ from: OrderStatus.ORDERED, money: null })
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
    vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockResolvedValue({
      from: OrderStatus.ORDERED,
      money: null,
    })
    vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(9)
    vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await setStatus(OrderStatus.READY, undefined, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]?.change).toEqual({
      status: { from: OrderStatus.ORDERED, to: OrderStatus.READY },
    })
    expect(response.json()).toEqual({ cashToHandBack: 0 })
  })

  it('audits the money of a rejected order with its refund', async () => {
    vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockResolvedValue({
      from: OrderStatus.READY,
      money: orderMoney({
        orderId: 4,
        paymentMethod: { id: 3, name: 'Balance' },
        refund: {
          status: 'refunded',
          amount: 600,
          balance: { from: 400, to: 1000 },
        },
      }),
    })
    vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(9)
    vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await setStatus(OrderStatus.REJECTED, undefined, prepare)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ cashToHandBack: 0 })
    expect(audits[0]?.targetId).toBe(4)
    expect(audits[0]?.change).toEqual({
      status: { from: OrderStatus.READY, to: OrderStatus.REJECTED },
      userId: 9,
      total: 600,
      paymentMethod: { id: 3, name: 'Balance' },
      refund: {
        status: 'refunded',
        amount: 600,
        balance: { from: 400, to: 1000 },
      },
    })
  })

  it('answers and audits the cash to hand back of a rejected order paid in cash', async () => {
    vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockResolvedValue({
      from: OrderStatus.READY,
      money: orderMoney({ cashToHandBack: 600 }),
    })
    vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(9)
    vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    const response = await setStatus(OrderStatus.REJECTED, undefined, prepare)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ cashToHandBack: 600 })
    expect(audits[0]?.change).toEqual(
      expect.objectContaining({ cashToHandBack: 600 }) as unknown,
    )
  })

  it('warns when the refund of a rejected order was skipped for a deleted user', async () => {
    vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockResolvedValue({
      from: OrderStatus.READY,
      money: orderMoney({
        userId: null,
        refund: { status: 'skipped', amount: 600 },
      }),
    })
    vi.spyOn(OrdersRepository.prototype, 'findOwner').mockResolvedValue(null)
    vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    const warns: unknown[] = []

    const response = await setStatus(OrderStatus.REJECTED, undefined, (app) => {
      vi.spyOn(app.log, 'warn').mockImplementation((...args: unknown[]) => {
        warns.push(args[0])
      })
    })

    expect(response.statusCode).toBe(200)
    expect(warns).toEqual([{ orderId: 4, amount: 600 }])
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
      vi.spyOn(OrdersRepository.prototype, 'updateStatus').mockResolvedValue({
        from: OrderStatus.ORDERED,
        money: null,
      })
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
