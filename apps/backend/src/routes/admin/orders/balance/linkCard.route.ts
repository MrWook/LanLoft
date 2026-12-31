import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  balanceUserParamsSchema,
  linkCardBodySchema,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import BalanceRepository from '../../../../db/repository/Balance'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Give the user a card in place of the one they had',
    tags: ['orders'],
    params: balanceUserParamsSchema,
    body: linkCardBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:userId/card',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersBalanceEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      try {
        await new BalanceRepository(fastify.db).linkCard(
          request.params.userId,
          request.body.uid,
          new Date(),
        )
      } catch (error) {
        rethrowOrderError(fastify, error, 'ordersBalanceEdit')
      }
    },
  )
}

export default routes
