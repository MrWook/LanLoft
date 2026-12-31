import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { discountBodySchema } from '@repo/shared/src/api/admin/orders/discounts.schema'
import { orderIdPayloadSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import DiscountsRepository from '../../../../db/repository/Discounts'
import discountValues from '../../../../services/orders/discountValues'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Add a discount to the shop',
    tags: ['orders'],
    body: discountBodySchema,
    response: {
      200: orderIdPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCatalogEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const values = discountValues(request.body)
      if (values === null) {
        throw fastify.customErrors.discountInvalid({
          origin: 'ordersCatalogEdit',
        })
      }
      return await new DiscountsRepository(fastify.db).create(values)
    },
  )
}

export default routes
