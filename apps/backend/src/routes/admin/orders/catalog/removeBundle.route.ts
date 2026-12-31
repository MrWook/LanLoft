import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import OrderCatalogRepository, {
  type CatalogImage,
} from '../../../../db/repository/OrderCatalog'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'
import removeCatalogImage from './helper/removeCatalogImage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a bundle from the order catalog',
    tags: ['orders'],
    params: orderParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/bundles/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCatalogEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      let image: CatalogImage | null
      try {
        image = await new OrderCatalogRepository(fastify.db).removeBundle(
          request.params.id,
        )
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersCatalogEdit')
      }
      if (!image) {
        throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
      }

      await removeCatalogImage(fastify, image)
    },
  )
}

export default routes
