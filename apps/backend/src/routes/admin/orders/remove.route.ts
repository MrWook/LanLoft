import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove an order of any user with its lines',
    tags: ['orders'],
    params: orderParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminRemove',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      if (!(await new OrdersRepository(fastify.db).remove(request.params.id))) {
        throw fastify.customErrors.notFound({ origin: 'ordersAdminRemove' })
      }
    },
  )
}

export default routes
