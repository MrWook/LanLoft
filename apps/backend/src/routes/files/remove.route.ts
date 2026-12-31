import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removeFileParamsSchema,
  removeFilePayloadSchema,
} from '@repo/shared/src/api/files/removeFile.schema'
import FilesRepository from '../../db/repository/Files'
import isReferencedRow from '../../db/isReferencedRow'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove files entry',
    tags: ['files'],
    params: removeFileParamsSchema,
    response: {
      200: removeFilePayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  // No liveUpdateTopics: no page lists the files, and a file a download or the catalog uses can't be removed
  fastify.delete(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'filesDelete' } },
    async (request) => {
      const filesRepository = new FilesRepository(fastify.db)
      const file = await filesRepository.findById(request.params.id)
      if (!file) {
        throw fastify.customErrors.notFound({ origin: 'filesDelete' })
      }
      // the row goes first: downloads and the catalog restrict its delete, and a file they use has to stay on disk
      const removeRow = async () => {
        try {
          return await filesRepository.remove(request.params.id)
        } catch (error) {
          if (isReferencedRow(error)) {
            throw fastify.customErrors.fileInUse({ origin: 'filesDelete' })
          }
          throw error
        }
      }
      // a request that removed the file since the read deletes it from disk as well
      const isRemoved = await removeRow()
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'filesDelete' })
      }
      await fastify.removeFile(file.filePath)
    },
  )
}

export default routes
