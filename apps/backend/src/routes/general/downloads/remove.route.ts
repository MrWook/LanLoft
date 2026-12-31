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

      // The rows go first, in one transaction, so a failure leaves no row that points at a file already gone from disk.
      // The transaction reads the files the download holds now, so an edit that swapped them meanwhile is included.
      const removed = await downloadsRepository.remove(request.params.id)
      if (!removed) {
        throw fastify.customErrors.notFound({ origin: 'downloadsDelete' })
      }
      // A link download has no file
      if (removed.filePath) {
        await fastify.removeFile(removed.filePath)
      }
      if (removed.imagePath) {
        await fastify.removeFile(removed.imagePath)
      }
    },
  )
}

export default routes
