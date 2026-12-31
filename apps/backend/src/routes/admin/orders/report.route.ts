import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { orderReportPayloadSchema } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import BalanceRepository from '../../../db/repository/Balance'
import OrdersRepository from '../../../db/repository/Orders'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Report what the orders hold per item, what they bring in per payment method, what the discounts took off and what the balances hold',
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
    async () => {
      const [report, balance] = await Promise.all([
        new OrdersRepository(fastify.db).report(),
        new BalanceRepository(fastify.db).totals(),
      ])
      return { ...report, balance }
    },
  )
}

export default routes
