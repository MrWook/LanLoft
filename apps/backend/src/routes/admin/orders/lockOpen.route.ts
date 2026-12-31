import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { lockOpenOrdersPayloadSchema } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import OrdersRepository from '../../../db/repository/Orders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Lock every open order that is not locked yet, so none can be canceled anymore',
    tags: ['orders'],
    response: {
      200: lockOpenOrdersPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/lock-open',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminUpdate',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async () => {
      const locked = await new OrdersRepository(fastify.db).lockOpen()
      return { locked }
    },
  )
}

export default routes
