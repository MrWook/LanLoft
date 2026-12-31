import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  catalogImageParamsSchema,
  catalogImagePayloadSchema,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import { auditRequest } from '../../../../services/auditLog/auditContext'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'
import removeCatalogImage from './helper/removeCatalogImage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove the image of an item or a bundle',
    tags: ['orders'],
    params: catalogImageParamsSchema,
    response: {
      200: catalogImagePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:kind/:id/image',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersCatalogEdit',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const { kind, id } = request.params
      // The id alone could be an item or a bundle.
      auditRequest(request, { change: { kind } })
      const catalogRepository = new OrderCatalogRepository(fastify.db)

      try {
        // the item lets go of the image first, since it references the row; the swap resolves the image it held
        // under a lock, so a change of the image at the same moment can't leave one behind
        const image = await catalogRepository.swapImage(kind, id, null)
        if (!image) {
          throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
        }
        await removeCatalogImage(fastify, image)
        return { imagePath: null }
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersCatalogEdit')
      }
    },
  )
}

export default routes
