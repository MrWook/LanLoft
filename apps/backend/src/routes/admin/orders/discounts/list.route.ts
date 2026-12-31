import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { discountsPayloadSchema } from '@repo/shared/src/api/admin/orders/discounts.schema'
import DiscountsRepository from '../../../../db/repository/Discounts'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the discounts of the shop, the ended and switched-off ones included',
    tags: ['orders'],
    response: {
      200: discountsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'ordersCatalogList' },
    },
    async () => await new DiscountsRepository(fastify.db).findAll(),
  )
}

export default routes
