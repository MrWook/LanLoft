import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeDownloadsParamsSchema,
  removeDownloadsPayloadSchema,
} from '@repo/shared/src/api/general/downloads/removeDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'
import FilesRepository from '../../../db/repository/Files'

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
      const filesRepository = new FilesRepository(fastify.db)

      const downloadData = await downloadsRepository.findById(request.params.id)
      if (!downloadData) {
        return
      }
      if (downloadData.filePath) {
        fastify.removeFile(downloadData.filePath)
      }
      if (downloadData.imagePath) {
        fastify.removeFile(downloadData.imagePath)
      }
      await downloadsRepository.remove(request.params.id)
      // a link download has no file row
      if (downloadData.fileId !== null) {
        await filesRepository.remove(downloadData.fileId)
      }
      await filesRepository.remove(downloadData.imageId)
    },
  )
}

export default routes
