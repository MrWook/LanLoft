import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { updateOrderStatusBodySchema } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'
import rethrowOrderError from '../../../services/orders/rethrowOrderError'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Move an order to another status',
    tags: ['orders'],
    params: orderParamsSchema,
    body: updateOrderStatusBodySchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/status',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminUpdate',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      // a rejection's refund is booked by the staff user
      const user = requireRequestUser(fastify, request, 'ordersAdminUpdate')

      try {
        await new OrdersRepository(fastify.db).updateStatus(
          request.params.id,
          request.body.status,
          new Date(),
          user.userId,
        )
      } catch (error) {
        rethrowOrderError(fastify, error, 'ordersAdminUpdate')
      }
    },
  )
}

export default routes
