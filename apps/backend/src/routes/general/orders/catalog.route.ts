import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { orderCatalogPayloadSchema } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import OrderCatalogRepository from '../../../db/repository/OrderCatalog'
import SettingsRepository from '../../../db/repository/Settings'
import readShopSettings from '../../../services/orders/readShopSettings'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List what attendees can order: the active items and bundles at their price of this moment, and the discounts running or to come',
    tags: ['orders'],
    response: {
      200: orderCatalogPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/catalog',
    { schema, config: { isPermissionNeeded: false, name: 'ordersCatalog' } },
    async () => {
      const { timeZone } = await readShopSettings(
        new SettingsRepository(fastify.db),
      )
      return await new OrderCatalogRepository(fastify.db).findOffer(
        new Date(),
        timeZone,
      )
    },
  )
}

export default routes
