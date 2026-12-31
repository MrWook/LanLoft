import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  balanceTransactionsQuerySchema,
  ownBalancePayloadSchema,
} from '@repo/shared/src/api/general/orders/balance.schema'
import BalanceRepository from '../../../db/repository/Balance'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Show your own balance with a page of the bookings, the newest or those older than `before`',
    tags: ['orders'],
    querystring: balanceTransactionsQuerySchema,
    response: {
      200: ownBalancePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/balance',
    { schema, config: { isPermissionNeeded: true, name: 'ordersList' } },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'ordersList')

      return await new BalanceRepository(fastify.db).findOwn(
        user.userId,
        request.query.before,
      )
    },
  )
}

export default routes
