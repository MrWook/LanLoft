import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { MultipartFile } from '@fastify/multipart'
import {
  createMarkupFileBodySchema,
  createMarkupFilePayloadSchema,
} from '@repo/shared/src/api/markup/createMarkupFile.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create file for markup content',
    tags: ['markup'],
    body: createMarkupFileBodySchema,
    response: {
      200: createMarkupFilePayloadSchema,
      404: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }

  // No liveUpdateTopics: the image shows only once the editor saves the markup, and that save publishes MARKUP
  fastify.post(
    '/file',
    { schema, config: { isPermissionNeeded: true, name: 'markupCreateFile' } },
    async (request) => {
      const file = request.body.file as MultipartFile
      // Stored as an image: the markup shows it as one, and an image always gets a random suffix, so the browser
      // keeps it for good (see uploadHeaders.ts) and every pasted screenshot, which the browser names image.png, fits
      const { id: fileId, filename } = await fastify.createFile(file, false)
      return {
        filename,
        fileId,
      }
    },
  )
}

export default routes
