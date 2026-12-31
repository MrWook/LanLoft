import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { updateOrderLockedBodySchema } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: "Lock an order against the attendee's cancel, or unlock it",
    tags: ['orders'],
    params: orderParamsSchema,
    body: updateOrderLockedBodySchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/locked',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminUpdate',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const isUpdated = await new OrdersRepository(fastify.db).setLocked(
        request.params.id,
        request.body.isLocked,
      )
      if (!isUpdated) {
        throw fastify.customErrors.notFound({ origin: 'ordersAdminUpdate' })
      }
    },
  )
}

export default routes
