import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  balanceAccountDetailsPayloadSchema,
  balanceUserParamsSchema,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import { balanceTransactionsQuerySchema } from '@repo/shared/src/api/general/orders/balance.schema'
import BalanceRepository from '../../../../db/repository/Balance'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Show one user with the card, the balance and a page of the bookings, the newest or those older than `before`',
    tags: ['orders'],
    params: balanceUserParamsSchema,
    querystring: balanceTransactionsQuerySchema,
    response: {
      200: balanceAccountDetailsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:userId',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'ordersBalanceView' },
    },
    async (request) => {
      const account = await new BalanceRepository(fastify.db).findAccount(
        request.params.userId,
        request.query.before,
      )
      if (!account) {
        throw fastify.customErrors.notFound({ origin: 'ordersBalanceView' })
      }

      return account
    },
  )
}

export default routes
