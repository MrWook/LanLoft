import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { MultipartFile } from '@fastify/multipart'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  catalogImageBodySchema,
  catalogImageParamsSchema,
  catalogImagePayloadSchema,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import FilesRepository from '../../../../db/repository/Files'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import rethrowOrderError from '../../../../services/orders/rethrowOrderError'
import removeCatalogImage from './helper/removeCatalogImage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Set the image of an item or a bundle, the old one is deleted',
    tags: ['orders'],
    params: catalogImageParamsSchema,
    body: catalogImageBodySchema,
    response: {
      200: catalogImagePayloadSchema,
      404: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }
  fastify.put(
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
      const catalogRepository = new OrderCatalogRepository(fastify.db)
      const filesRepository = new FilesRepository(fastify.db)

      const oldImage = await catalogRepository.findImage(kind, id)
      if (!oldImage) {
        throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
      }

      const { id: imageId } = await fastify.createFile(
        request.body.image as MultipartFile,
        false,
      )
      const newFile = await filesRepository.findById(imageId)
      if (!newFile) {
        throw fastify.customErrors.notFound({ origin: 'ordersCatalogEdit' })
      }

      try {
        await catalogRepository.setImage(kind, id, imageId)
      } catch (error) {
        await removeCatalogImage(fastify, {
          imageId,
          imagePath: newFile.filePath,
        })
        return rethrowOrderError(fastify, error, 'ordersCatalogEdit')
      }
      // the item let go of its old image, so that can go now
      await removeCatalogImage(fastify, oldImage)

      return { imagePath: newFile.filePath }
    },
  )
}

export default routes
