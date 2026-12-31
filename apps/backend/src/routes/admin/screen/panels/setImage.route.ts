import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  screenPanelImageBodySchema,
  screenPanelImagePayloadSchema,
  screenPanelParamsSchema,
} from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import ScreenPanelsRepository, {
  type ScreenPanelImageHolder,
} from '../../../../db/repository/ScreenPanels'
import isCatalogImage from '../../orders/catalog/helper/isCatalogImage'
import { isMultipartFile } from '../../../../services/helpDesk/helpDeskImages'
import removeScreenPanelImage from './helper/removeScreenPanelImage'
import checkUploadSpace from '../../../../fastify/hooks/checkUploadSpace'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Set the image of a panel, the old one is deleted',
    tags: ['screen'],
    params: screenPanelParamsSchema,
    body: screenPanelImageBodySchema,
    response: {
      200: screenPanelImagePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      507: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }
  fastify.put(
    '/:id/image',
    {
      schema,
      onRequest: checkUploadSpace,
      config: {
        isPermissionNeeded: true,
        name: 'screenPanelsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
      },
    },
    async (request) => {
      const { id } = request.params
      const { image } = request.body
      // The same formats as the sponsors' logos: the file is served from the public folder, so an svg or html page
      // would run its script on the origin of the app.
      if (!isMultipartFile(image) || !isCatalogImage(image)) {
        throw fastify.customErrors.screenPanelImageType({
          origin: 'screenPanelsEdit',
        })
      }
      const repository = new ScreenPanelsRepository(fastify.db)

      // Only spares storing a file for an unknown panel, the image to delete is the one the swap replaces
      const current = await repository.findImage(id)
      if (!current) {
        throw fastify.customErrors.screenPanelNotFound({
          origin: 'screenPanelsEdit',
        })
      }

      const { id: fileId, filePath } = await fastify.createFile(image, false)
      // A failed cleanup is logged and leaves the file behind, it must not hide the error that made it necessary
      const discardNewImage = async () => {
        try {
          await removeScreenPanelImage(fastify, { id: fileId, filePath })
        } catch (error) {
          request.log.error({ err: error }, 'Could not delete the new image')
        }
      }

      let replaced: ScreenPanelImageHolder | null
      try {
        replaced = await repository.setImage(id, fileId)
      } catch (error) {
        await discardNewImage()
        throw error
      }
      if (!replaced) {
        // the panel was deleted meanwhile
        await discardNewImage()
        throw fastify.customErrors.screenPanelNotFound({
          origin: 'screenPanelsEdit',
        })
      }
      // the panel let go of its old image, so that can go now
      await removeScreenPanelImage(fastify, replaced.image)

      return { imageUrl: filePath }
    },
  )
}

export default routes
