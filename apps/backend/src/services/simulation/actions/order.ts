import {
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import { expectedPriceKey } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'
import {
  pick,
  presentAttendees,
  randomInt,
  read,
  send,
  shuffle,
  simUserIds,
} from './helpers'
import type { SimulationAction } from './types'

// The open orders the simulated users may hold at once. The counter of handleOrder catches up with them, but the items
// without a stock never run out, so without a cap a slow counter would let them pile up in the real counter's queue
// and hold back the archive (partyOpenMoney).
export const SIM_OPEN_ORDERS_MAX = 10

// An attendee orders one to three items of the catalog, paid by hand at the counter: a balance would need a top-up first
const order: SimulationAction = {
  name: 'order',
  weight: 5,
  async run(context) {
    const open = await new OrdersRepository(context.fastify.db).findOpenOfUsers(
      [...simUserIds(context)],
    )
    if (open.length >= SIM_OPEN_ORDERS_MAX) {
      return 'skipped'
    }
    const buyer = pick(context.random, await presentAttendees(context))
    if (!buyer) {
      return 'skipped'
    }
    const catalog = await read(context, buyer, '/api/general/orders/catalog')
    if ('result' in catalog) {
      return catalog.result
    }

    const offer = catalog.data as OrderCatalogPayload
    const method = offer.paymentMethods.find(
      (candidate) => candidate.kind === PaymentMethodKind.MANUAL,
    )
    const available = offer.items.filter(
      (item) => item.stock === null || item.stock > 0,
    )
    if (!method || !available.length) {
      return 'skipped'
    }

    const items = shuffle(context.random, available).slice(
      0,
      randomInt(context.random, 1, 3),
    )
    return await send(context, buyer, {
      method: 'POST',
      url: '/api/general/orders',
      body: {
        paymentMethodId: method.id,
        note: '',
        lines: items.map((item) => ({
          kind: OrderLineKind.ITEM,
          id: item.id,
          // a stock of one can't take two
          quantity:
            item.stock === null || item.stock > 1
              ? randomInt(context.random, 1, 2)
              : 1,
        })),
        // the prices the catalog showed, as the shop sends them
        expectedPrices: Object.fromEntries(
          items.map((item) => [
            expectedPriceKey(OrderLineKind.ITEM, item.id),
            item.price,
          ]),
        ),
      },
    })
  },
}

export default order
