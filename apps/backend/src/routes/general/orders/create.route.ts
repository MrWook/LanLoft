import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  orderIdPayloadSchema,
  placeOrderBodySchema,
} from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'
import SettingsRepository from '../../../db/repository/Settings'
import isShopOpen from '@repo/shared/src/api/admin/settings/isShopOpen'
import readShopSettings from '../../../services/orders/readShopSettings'
import rethrowOrderError from '../../../services/orders/rethrowOrderError'
import notifyLowStock from '../../admin/orders/helper/notifyLowStock'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Place an order for yourself',
    tags: ['orders'],
    body: placeOrderBodySchema,
    response: {
      200: orderIdPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCreate',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'ordersCreate')

      // The counter's switch and the opening hours close the shop for attendees only; the sale and the queue go on
      const shop = await readShopSettings(new SettingsRepository(fastify.db))
      if (!isShopOpen(shop, new Date(), shop.timeZone)) {
        throw fastify.customErrors.shopClosed({ origin: 'ordersCreate' })
      }

      let placed: Awaited<ReturnType<OrdersRepository['place']>>
      try {
        placed = await new OrdersRepository(fastify.db).place(
          user.userId,
          { ...request.body, note: request.body.note.trim() },
          new Date(),
          shop.timeZone,
        )
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersCreate')
      }

      // The order is stored, so the staff hears of the shortage after the commit
      await notifyLowStock(fastify, placed.lowStock)
      return { id: placed.id }
    },
  )
}

export default routes
