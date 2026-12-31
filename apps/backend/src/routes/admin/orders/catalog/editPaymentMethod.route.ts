import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { paymentMethodBodySchema } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit a payment method of the order catalog',
    tags: ['orders'],
    params: orderParamsSchema,
    body: paymentMethodBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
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
      let isUpdated: boolean
      try {
        isUpdated = await new OrderCatalogRepository(
          fastify.db,
        ).updatePaymentMethod(request.params.id, {
          ...request.body,
          name: request.body.name.trim(),
        })
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersCatalogEdit')
      }
      if (!isUpdated) {
        throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
      }
    },
  )
}

export default routes
