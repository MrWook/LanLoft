import {
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import { expectedPriceKey } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import {
  pick,
  presentAttendees,
  randomInt,
  read,
  send,
  shuffle,
} from './helpers'
import type { SimulationAction } from './types'

// An attendee orders one to three items of the catalog, paid by hand at the counter: a balance would need a top-up first
const order: SimulationAction = {
  name: 'order',
  weight: 5,
  async run(context) {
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
