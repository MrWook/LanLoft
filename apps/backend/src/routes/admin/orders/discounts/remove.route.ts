import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import DiscountsRepository from '../../../../db/repository/Discounts'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a discount from the shop; the orders keep the prices it gave',
    tags: ['orders'],
    params: orderParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCatalogEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const isRemoved = await new DiscountsRepository(fastify.db).remove(
        request.params.id,
      )
      if (!isRemoved) {
        throw fastify.customErrors.discountNotFound({
          origin: 'ordersCatalogEdit',
        })
      }
    },
  )
}

export default routes
