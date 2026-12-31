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

  fastify.post(
    '/file',
    { schema, config: { isPermissionNeeded: true, name: 'markupCreateFile' } },
    async (request) => {
      const file = request.body.file as MultipartFile
      // the browser names every pasted screenshot image.png, and the markup links whatever name it gets back
      const { id: fileId, filename } = await fastify.createFile(file, true, {
        renameTaken: true,
      })
      return {
        filename,
        fileId,
      }
    },
  )
}

export default routes
