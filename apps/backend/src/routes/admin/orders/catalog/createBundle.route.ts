import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { orderBundleBodySchema } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { orderIdPayloadSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Add a bundle of items to the order catalog',
    tags: ['orders'],
    body: orderBundleBodySchema,
    response: {
      200: orderIdPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/bundles',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCatalogEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      try {
        return await new OrderCatalogRepository(fastify.db).createBundle({
          ...request.body,
          name: request.body.name.trim(),
          description: request.body.description.trim(),
        })
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersCatalogEdit')
      }
    },
  )
}

export default routes
