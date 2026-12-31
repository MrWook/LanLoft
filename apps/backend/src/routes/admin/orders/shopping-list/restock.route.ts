import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  restockBodySchema,
  restockPayloadSchema,
} from '@repo/shared/src/api/admin/orders/shoppingList.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import { auditRequest } from '../../../../services/auditLog/auditContext'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Add bought items to the stock of an item',
    tags: ['orders'],
    params: orderParamsSchema,
    body: restockBodySchema,
    response: {
      200: restockPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/restock',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersRestock',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const { quantity } = request.body
      let stock: number | null
      try {
        stock = await new OrderCatalogRepository(fastify.db).restock(
          request.params.id,
          quantity,
        )
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersRestock')
      }
      if (stock === null) {
        throw fastify.customErrors.notFound({ origin: 'ordersRestock' })
      }

      auditRequest(request, { change: { quantity, stock: { to: stock } } })
      return { stock }
    },
  )
}

export default routes
