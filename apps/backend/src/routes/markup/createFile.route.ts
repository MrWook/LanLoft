import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { MultipartFile } from '@fastify/multipart'
import {
  createMarkupFileBodySchema,
  createMarkupFilePayloadSchema,
} from '@repo/shared/src/api/markup/createMarkupFile.schema'
import isCatalogImage from '../admin/orders/catalog/helper/isCatalogImage'
import checkUploadSpace from '../../fastify/hooks/checkUploadSpace'
import { markUnnamedMarkupImages } from '../../services/markup/markupImages'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create file for markup content',
    tags: ['markup'],
    body: createMarkupFileBodySchema,
    response: {
      200: createMarkupFilePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      507: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }

  // No liveUpdateTopics: the image shows only once the editor saves the markup, and that save publishes MARKUP
  fastify.post(
    '/file',
    {
      schema,
      onRequest: checkUploadSpace,
      config: { isPermissionNeeded: true, name: 'markupCreateFile' },
    },
    async (request) => {
      const file = request.body.file as MultipartFile
      // Shown as an image from the public folder, so a zip or an svg is refused before it is stored
      if (!isCatalogImage(file)) {
        throw fastify.customErrors.orderImageType({
          origin: 'markupCreateFile',
        })
      }
      // Stored as an image: the markup shows it as one, and an image always gets a random suffix, so the browser
      // keeps it for good (see uploadHeaders.ts) and every pasted screenshot, which the browser names image.png, fits
      const {
        id: fileId,
        filename,
        filePath,
      } = await fastify.createFile(file, false)
      // No text names it until the editor saves, and a cancelled dialog or a closed tab never does, so it starts its
      // grace period now and goes after it unless a saved text names it by then
      await markUnnamedMarkupImages(fastify, [filePath])
      return {
        filename,
        fileId,
      }
    },
  )
}

export default routes
