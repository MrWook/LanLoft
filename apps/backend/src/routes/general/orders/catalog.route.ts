import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { orderCatalogPayloadSchema } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import OrderCatalogRepository from '../../../db/repository/OrderCatalog'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List what attendees can order: the active items and bundles',
    tags: ['orders'],
    response: {
      200: orderCatalogPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/catalog',
    { schema, config: { isPermissionNeeded: false, name: 'ordersCatalog' } },
    async () => await new OrderCatalogRepository(fastify.db).findOffer(),
  )
}

export default routes
