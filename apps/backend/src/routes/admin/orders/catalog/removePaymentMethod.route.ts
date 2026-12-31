import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a payment method from the order catalog',
    tags: ['orders'],
    params: orderParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/payment-methods/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCatalogEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      let isRemoved: boolean
      try {
        isRemoved = await new OrderCatalogRepository(
          fastify.db,
        ).removePaymentMethod(request.params.id)
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersCatalogEdit')
      }
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
      }
    },
  )
}

export default routes
