import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import fs from 'fs'
import path from 'node:path'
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
    { schema, config: { isPermissionNeeded: true, name: 'downloadsDelete' } },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)
      const filesRepository = new FilesRepository(fastify.db)

      const downloadData = await downloadsRepository.findById(request.params.id)
      if (!downloadData) {
        return
      }
      if (downloadData.filePath) {
        const filePath = path.join(
          fastify.config.APP_STATIC.publicPaths.publicPath,
          downloadData.filePath,
        )
        if (fs.existsSync(filePath)) {
          fs.rmSync(filePath)
        }
      }
      if (downloadData.imagePath) {
        const filePath = path.join(
          fastify.config.APP_STATIC.publicPaths.publicPath,
          downloadData.imagePath,
        )
        if (fs.existsSync(filePath)) {
          fs.rmSync(filePath)
        }
      }
      await downloadsRepository.remove(request.params.id)
      await filesRepository.remove(downloadData.fileId)
      await filesRepository.remove(downloadData.imageId)
    },
  )
}

export default routes
