import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { orderItemEditBodySchema } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit an item of the order catalog',
    tags: ['orders'],
    params: orderParamsSchema,
    body: orderItemEditBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/items/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCatalogEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const { loadedStock, ...item } = request.body
      let isUpdated: boolean
      try {
        isUpdated = await new OrderCatalogRepository(fastify.db).updateItem(
          request.params.id,
          {
            ...item,
            name: item.name.trim(),
            description: item.description.trim(),
          },
          loadedStock,
        )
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
