import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  sellBodySchema,
  sellPayloadSchema,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import OrdersRepository from '../../../db/repository/Orders'
import rethrowOrderError from '../../../services/orders/rethrowOrderError'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Sell at the counter: an order that is done and paid at once, charged to the balance of the card when one is given',
    tags: ['orders'],
    body: sellBodySchema,
    response: {
      200: sellPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/sales',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminSell',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      // the charge on the balance is booked by the staff user
      const user = requireRequestUser(fastify, request, 'ordersAdminSell')

      try {
        return await new OrdersRepository(fastify.db).sell(
          user.userId,
          request.body,
          new Date(),
        )
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersAdminSell')
      }
    },
  )
}

export default routes
