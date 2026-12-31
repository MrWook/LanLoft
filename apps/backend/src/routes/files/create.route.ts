import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { MultipartFile } from '@fastify/multipart'
import {
  createFileBodySchema,
  createFilePayloadSchema,
} from '@repo/shared/src/api/files/createFile.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create files entry',
    tags: ['files'],
    body: createFileBodySchema,
    response: {
      200: createFilePayloadSchema,
      404: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }
  fastify.post(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'filesCreate' } },
    async (request) => {
      await fastify.createFile(request.body.file as MultipartFile)
    },
  )
}

export default routes
