import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeDownloadsParamsSchema,
  removeDownloadsPayloadSchema,
} from '@repo/shared/src/api/general/downloads/removeDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove downloads entry',
    tags: ['downloads'],
    params: removeDownloadsParamsSchema,
    response: {
      200: removeDownloadsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'downloadsDelete',
        liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
      },
    },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)

      const downloadData = await downloadsRepository.findById(request.params.id)
      if (!downloadData) {
        throw fastify.customErrors.notFound({ origin: 'downloadsDelete' })
      }
      // The rows go first, in one transaction, so a failure leaves no row that points at a file already gone from disk.
      // A link download has no file row.
      const fileIds = [downloadData.fileId, downloadData.imageId].filter(
        (fileId) => fileId !== null,
      )
      const isRemoved = await downloadsRepository.remove(
        request.params.id,
        fileIds,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'downloadsDelete' })
      }
      if (downloadData.filePath) {
        await fastify.removeFile(downloadData.filePath)
      }
      if (downloadData.imagePath) {
        await fastify.removeFile(downloadData.imagePath)
      }
    },
  )
}

export default routes
