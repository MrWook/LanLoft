import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { updateOrderPaidBodySchema } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'
import rethrowOrderError from '../../../services/orders/rethrowOrderError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Set or clear the paid flag of an order',
    tags: ['orders'],
    params: orderParamsSchema,
    body: updateOrderPaidBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/paid',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminUpdate',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      let isUpdated = false
      try {
        isUpdated = await new OrdersRepository(fastify.db).setPaid(
          request.params.id,
          request.body.isPaid,
        )
      } catch (error) {
        rethrowOrderError(fastify, error, 'ordersAdminUpdate')
      }
      if (!isUpdated) {
        throw fastify.customErrors.notFound({ origin: 'ordersAdminUpdate' })
      }
    },
  )
}

export default routes
