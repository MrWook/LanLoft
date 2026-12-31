import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { MultipartFile } from '@fastify/multipart'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  catalogImageBodySchema,
  catalogImageParamsSchema,
  catalogImagePayloadSchema,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import OrderCatalogRepository, {
  type CatalogImage,
} from '../../../../db/repository/OrderCatalog'
import { auditRequest } from '../../../../services/auditLog/auditContext'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'
import isCatalogImage from './helper/isCatalogImage'
import removeCatalogImage from './helper/removeCatalogImage'
import checkUploadSpace from '../../../../fastify/hooks/checkUploadSpace'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Set the image of an item or a bundle, the old one is deleted',
    tags: ['orders'],
    params: catalogImageParamsSchema,
    body: catalogImageBodySchema,
    response: {
      200: catalogImagePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      507: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }
  fastify.put(
    '/:kind/:id/image',
    {
      schema,
      onRequest: checkUploadSpace,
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
      const image = request.body.image as MultipartFile
      if (!isCatalogImage(image)) {
        throw fastify.customErrors.orderImageType({
          origin: 'ordersCatalogEdit',
        })
      }
      const catalogRepository = new OrderCatalogRepository(fastify.db)

      // Only spares storing a file for an unknown item, the image to delete is the one the swap replaces
      const currentImage = await catalogRepository.findImage(kind, id)
      if (!currentImage) {
        throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
      }

      const { id: imageId, filePath } = await fastify.createFile(image, false)
      // A failed cleanup is logged and leaves the file behind, it must not hide the error that made it necessary
      const discardNewImage = async () => {
        try {
          await removeCatalogImage(fastify, { imageId, imagePath: filePath })
        } catch (error) {
          request.log.error({ err: error }, 'Could not delete the new image')
        }
      }

      let oldImage: CatalogImage | null
      try {
        oldImage = await catalogRepository.swapImage(kind, id, imageId)
      } catch (error) {
        await discardNewImage()
        return rethrowOrderError(fastify, error, 'ordersCatalogEdit')
      }
      if (!oldImage) {
        // the item or bundle was deleted meanwhile
        await discardNewImage()
        throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
      }
      // the item let go of its old image, so that can go now
      await removeCatalogImage(fastify, oldImage)

      return { imagePath: filePath }
    },
  )
}

export default routes
