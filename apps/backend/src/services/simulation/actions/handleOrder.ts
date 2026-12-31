import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import OrdersRepository from '../../../db/repository/Orders'
import { pick, send, simUserIds, staffUser } from './helpers'
import type { SimulationAction } from './types'

// The counter moves one open order of a simulated user a step on: it gets ready, then paid, then handed over. An order
// takes three of its runs and one of order's, so it weighs three times as much, or the open orders would only grow.
const handleOrder: SimulationAction = {
  name: 'handleOrder',
  weight: 15,
  async run(context) {
    const counter = await staffUser(context, 'orders')
    if (!counter) {
      return 'skipped'
    }

    // the orders of real attendees are the real counter's business. They are read from the database, not from the
    // counter's first page, which real orders may fill, so the simulated ones would never be finished.
    const open = await new OrdersRepository(context.fastify.db).findOpenOfUsers(
      [...simUserIds(context)],
    )
    const entry = pick(context.random, open)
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
