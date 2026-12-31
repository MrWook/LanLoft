import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { adminOrdersQuerySchema } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { orderListPayloadSchema } from '@repo/shared/src/api/general/orders/orderList.schema'
import OrdersRepository from '../../../db/repository/Orders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the open orders (the queue) or the closed ones',
    tags: ['orders'],
    querystring: adminOrdersQuerySchema,
    response: {
      200: orderListPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'ordersAdminList' } },
    async (request) =>
      await new OrdersRepository(fastify.db).findByScope(request.query.scope),
  )
}

export default routes
