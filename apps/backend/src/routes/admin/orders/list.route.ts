import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  adminOrderListPayloadSchema,
  adminOrdersQuerySchema,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import OrdersRepository from '../../../db/repository/Orders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List a page of the open orders (the queue) or the closed ones',
    tags: ['orders'],
    querystring: adminOrdersQuerySchema,
    response: {
      200: adminOrderListPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'ordersAdminList' } },
    async (request) =>
      await new OrdersRepository(fastify.db).findPage(
        request.query.scope,
        request.query.status,
        request.query.page,
        request.query.search,
      ),
  )
}

export default routes
