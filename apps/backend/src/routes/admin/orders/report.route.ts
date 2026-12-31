import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { orderReportPayloadSchema } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import OrdersRepository from '../../../db/repository/Orders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Report what the orders hold per item and what they bring in per payment method',
    tags: ['orders'],
    response: {
      200: orderReportPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/report',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'ordersAdminReport' },
    },
    async () => await new OrdersRepository(fastify.db).report(),
  )
}

export default routes
