import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { removeOrderQuerySchema } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrdersRepository from '../../../db/repository/Orders'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { auditRequest } from '../../../services/auditLog/auditContext'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove an order of any user with its lines',
    tags: ['orders'],
    params: orderParamsSchema,
    querystring: removeOrderQuerySchema,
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
      // the refund of a charge on the balance is booked by the staff user
      const user = requireRequestUser(fastify, request, 'ordersAdminRemove')

      // A delete has no body, so without this the row would not say that the stock went back as well.
      if (request.query.restock === true) {
        auditRequest(request, { change: { restock: true } })
      }
      const isRemoved = await new OrdersRepository(fastify.db).remove(
        request.params.id,
        new Date(),
        user.userId,
        request.query.restock === true,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'ordersAdminRemove' })
      }
    },
  )
}

export default routes
