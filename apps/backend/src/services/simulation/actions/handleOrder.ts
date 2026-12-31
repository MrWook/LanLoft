import {
  OrderScope,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { AdminOrderListPayload } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { pick, read, send, simUserIds, staffUser } from './helpers'
import type { SimulationAction } from './types'

// The counter moves one open order of a simulated user a step on: it gets ready, then paid, then handed over
const handleOrder: SimulationAction = {
  name: 'handleOrder',
  weight: 5,
  async run(context) {
    const counter = await staffUser(context, 'orders')
    if (!counter) {
      return 'skipped'
    }
    const orders = await read(context, counter, '/api/admin/orders', {
      scope: OrderScope.OPEN,
    })
    if ('result' in orders) {
      return orders.result
    }

    // the orders of real attendees are the real counter's business. The first page holds the oldest open orders, the
    // ones the counter works on first.
    const ids = simUserIds(context)
    const entry = pick(
      context.random,
      (orders.data as AdminOrderListPayload).orders.filter(
        (candidate) => candidate.userId !== null && ids.has(candidate.userId),
      ),
    )
    if (!entry) {
      return 'skipped'
    }

    const url = `/api/admin/orders/${String(entry.id)}`
    if (entry.status === OrderStatus.ORDERED) {
      return await send(context, counter, {
        method: 'PUT',
        url: `${url}/status`,
        body: { status: OrderStatus.READY },
      })
    }
    if (!entry.isPaid) {
      return await send(context, counter, {
        method: 'PUT',
        url: `${url}/paid`,
        body: { isPaid: true },
      })
    }
    return await send(context, counter, {
      method: 'PUT',
      url: `${url}/status`,
      body: { status: OrderStatus.DONE },
    })
  },
}

export default handleOrder
