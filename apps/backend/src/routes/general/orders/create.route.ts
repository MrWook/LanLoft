import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  orderIdPayloadSchema,
  placeOrderBodySchema,
} from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'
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

      let placed: Awaited<ReturnType<OrdersRepository['place']>>
      try {
        placed = await new OrdersRepository(fastify.db).place(
          user.userId,
          { ...request.body, note: request.body.note.trim() },
          new Date(),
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
