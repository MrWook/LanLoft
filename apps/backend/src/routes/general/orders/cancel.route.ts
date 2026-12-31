import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'
import rethrowOrderError from '../../../services/orders/rethrowOrderError'
import { auditOrderMoney } from '../../../services/orders/auditOrderMoney'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Cancel your own order while it is ordered and not locked',
    tags: ['orders'],
    params: orderParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/cancel',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersUpdate',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'ordersUpdate')

      try {
        const money = await new OrdersRepository(fastify.db).cancel(
          request.params.id,
          user.userId,
          new Date(),
        )
        auditOrderMoney(request, fastify.log, money)
      } catch (error) {
        rethrowOrderError(fastify, error, 'ordersUpdate')
      }
    },
  )
}

export default routes
