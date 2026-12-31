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
        const image = await catalogRepository.findImage(kind, id)
        if (!image) {
          throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
        }

        // the item lets go of the image first, since it references the row
        const isSet = await catalogRepository.setImage(kind, id, null)
        if (!isSet) {
          // deleted meanwhile, which deletes the image with it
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
