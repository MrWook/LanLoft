import { describe, expect, it, vi } from 'vitest'
import {
  OrderLineKind,
  OrderScope,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { AdminOrderEntry } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import OrdersRepository from '../../../db/repository/Orders'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const order: AdminOrderEntry = {
  id: 4,
  userId: null,
  username: null,
  status: OrderStatus.DONE,
  isLocked: true,
  isPaid: true,
  note: '',
  paymentMethodId: 1,
  paymentMethodName: 'Bar',
  total: 800,
  createdAt: '2019-11-22T13:00:00.000Z',
  statusChangedAt: '2019-11-22T13:30:00.000Z',
  handedOutAt: '2019-11-22T13:30:00.000Z',
  charged: 800,
  lines: [
    {
      id: 8,
      kind: OrderLineKind.BUNDLE,
      itemId: null,
      itemGroupId: null,
      name: 'Pizza und Cola',
      price: 800,
      quantity: 1,
      contents: [{ itemId: 1, name: 'Cola', quantity: 1 }],
    },
  ],
}

const list = async (query: string) =>
  await injectAs(listRoute, { method: 'GET', url: `/tournaments${query}` })

describe('GET /admin/orders', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersAdminList', isPermissionNeeded: true },
    })
  })

  it.each([OrderScope.OPEN, OrderScope.CLOSED])(
    'should list the first page of the scope %s',
    async (scope) => {
      const findPageMock = vi
        .spyOn(OrdersRepository.prototype, 'findPage')
        .mockResolvedValue({ orders: [order], total: 1, lockable: 0 })

      const response = await list(`?scope=${scope}`)

      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({
        orders: [order],
        total: 1,
        lockable: 0,
      })
      expect(findPageMock).toHaveBeenCalledExactlyOnceWith(
        scope,
        undefined,
        1,
        undefined,
      )
    },
  )

  it('should pass the status and the page on', async () => {
    const findPageMock = vi
      .spyOn(OrdersRepository.prototype, 'findPage')
      .mockResolvedValue({ orders: [], total: 30, lockable: 2 })

    const response = await list(
      `?scope=${OrderScope.OPEN}&status=${OrderStatus.READY}&page=2`,
    )

    expect(response.statusCode).toBe(200)
    expect(findPageMock).toHaveBeenCalledExactlyOnceWith(
      OrderScope.OPEN,
      OrderStatus.READY,
      2,
      undefined,
    )
  })

  it('should pass the search on', async () => {
    const findPageMock = vi
      .spyOn(OrdersRepository.prototype, 'findPage')
      .mockResolvedValue({ orders: [], total: 0, lockable: 0 })

    const response = await list(`?scope=${OrderScope.OPEN}&search=%2312`)

    expect(response.statusCode).toBe(200)
    expect(findPageMock).toHaveBeenCalledExactlyOnceWith(
      OrderScope.OPEN,
      undefined,
      1,
      '#12',
    )
  })

  it.each([
    ['no scope', ''],
    ['the scope all', '?scope=all'],
    ['page 0', `?scope=${OrderScope.OPEN}&page=0`],
    ['an unknown status', `?scope=${OrderScope.OPEN}&status=lost`],
    [
      'a search too long',
      `?scope=${OrderScope.OPEN}&search=${'a'.repeat(101)}`,
    ],
  ])('should reject %s', async (_name, query) => {
    const findPageMock = vi.spyOn(OrdersRepository.prototype, 'findPage')

    const response = await list(query)

    expect(response.statusCode).toBe(400)
    expect(findPageMock).not.toHaveBeenCalled()
  })
})
