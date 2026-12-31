import { describe, expect, it, vi } from 'vitest'
import {
  OrderLineKind,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import OrdersRepository from '../../../db/repository/Orders'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const order: OrderEntry = {
  id: 4,
  userId: 5,
  username: 'user1',
  status: OrderStatus.ORDERED,
  isLocked: false,
  isPaid: false,
  note: 'ohne Zwiebeln',
  paymentMethodId: 1,
  paymentMethodName: 'Bar',
  total: 500,
  createdAt: '2019-11-22T13:00:00.000Z',
  statusChangedAt: '2019-11-22T13:00:00.000Z',
  lines: [
    {
      id: 8,
      kind: OrderLineKind.ITEM,
      itemId: 3,
      itemGroupId: null,
      name: 'Cola',
      price: 250,
      quantity: 2,
      contents: null,
    },
  ],
}

describe('GET /general/orders', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersList', isPermissionNeeded: true },
    })
  })

  it('should list the orders of the user who asks, and no other', async () => {
    const findByUserMock = vi
      .spyOn(OrdersRepository.prototype, 'findByUser')
      .mockResolvedValue([order])

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/tournaments?userId=99' },
      { ...ATTENDEE, userId: 7 },
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([order])
    expect(findByUserMock).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('should answer 401 without a user', async () => {
    const findByUserMock = vi.spyOn(OrdersRepository.prototype, 'findByUser')

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/tournaments' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(findByUserMock).not.toHaveBeenCalled()
  })
})
