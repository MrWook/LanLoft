import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { adminOrderCatalogPayloadSchema } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the whole order catalog, what is switched off included',
    tags: ['orders'],
    response: {
      200: adminOrderCatalogPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'ordersCatalogList' },
    },
    async () => await new OrderCatalogRepository(fastify.db).findAll(),
  )
}

export default routes
