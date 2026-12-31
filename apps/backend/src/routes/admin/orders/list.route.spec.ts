import { describe, expect, it, vi } from 'vitest'
import {
  OrderLineKind,
  OrderScope,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import OrdersRepository from '../../../db/repository/Orders'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const order: OrderEntry = {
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
    'should list the orders of the scope %s',
    async (scope) => {
      const findByScopeMock = vi
        .spyOn(OrdersRepository.prototype, 'findByScope')
        .mockResolvedValue([order])

      const response = await list(`?scope=${scope}`)

      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual([order])
      expect(findByScopeMock).toHaveBeenCalledExactlyOnceWith(scope)
    },
  )

  it.each([
    ['no scope', ''],
    ['the scope all', '?scope=all'],
  ])('should reject %s', async (_name, query) => {
    const findByScopeMock = vi.spyOn(OrdersRepository.prototype, 'findByScope')

    const response = await list(query)

    expect(response.statusCode).toBe(400)
    expect(findByScopeMock).not.toHaveBeenCalled()
  })
})
