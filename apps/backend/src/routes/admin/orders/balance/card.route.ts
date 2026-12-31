import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  cardOwnerPayloadSchema,
  cardParamsSchema,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import BalanceRepository from '../../../../db/repository/Balance'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Find the user who holds a card, in any notation of its uid; the user is null for a card nobody holds',
    tags: ['orders'],
    params: cardParamsSchema,
    response: {
      200: cardOwnerPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/cards/:uid',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'ordersBalanceView' },
    },
    async (request) => {
      const userId = await new BalanceRepository(fastify.db).findUserIdByCard(
        request.params.uid,
      )
      return { userId }
    },
  )
}

export default routes
