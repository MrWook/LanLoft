import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { discountBodySchema } from '@repo/shared/src/api/admin/orders/discounts.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import DiscountsRepository from '../../../../db/repository/Discounts'
import discountValues from '../../../../services/orders/discountValues'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit a discount of the shop',
    tags: ['orders'],
    params: orderParamsSchema,
    body: discountBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id',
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
      const isUpdated = await new DiscountsRepository(fastify.db).update(
        request.params.id,
        values,
      )
      if (!isUpdated) {
        throw fastify.customErrors.discountNotFound({
          origin: 'ordersCatalogEdit',
        })
      }
    },
  )
}

export default routes
