import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { balanceUserParamsSchema } from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import BalanceRepository from '../../../../db/repository/Balance'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Take the card away from the user',
    tags: ['orders'],
    params: balanceUserParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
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
      const isUnlinked = await new BalanceRepository(fastify.db).unlinkCard(
        request.params.userId,
      )
      if (!isUnlinked) {
        throw fastify.customErrors.notFound({ origin: 'ordersBalanceEdit' })
      }
    },
  )
}

export default routes
