import fs from 'fs'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removeFileParamsSchema,
  removeFilePayloadSchema,
} from '@repo/shared/src/api/files/removeFile.schema'
import FilesRepository from '../../db/repository/Files'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove files entry',
    tags: ['files'],
    params: removeFileParamsSchema,
    response: {
      200: removeFilePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'filesDelete' } },
    async (request) => {
      const filesRepository = new FilesRepository(fastify.db)
      const file = await filesRepository.findById(request.params.id)
      if (file) {
        fs.rmSync(file.filePath)
        await filesRepository.remove(request.params.id)
      }
    },
  )
}

export default routes
