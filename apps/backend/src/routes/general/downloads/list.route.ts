import fs from 'fs'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'
import holdsPermission from '../../../fastify/plugins/authenticate/holdsPermission'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List downloads',
    tags: ['downloads'],
    response: {
      200: listDownloadsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  // in bytes, null when the file is missing on the disk
  const getFileSize = async (filePath: string | null) => {
    if (!filePath) {
      return null
    }
    try {
      const stats = await fs.promises.stat(fastify.resolvePublicFile(filePath))
      return stats.isFile() ? stats.size : null
    } catch {
      return null
    }
  }

  fastify.get(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'downloadsList',
      },
    },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)

      // The counts are for the editors; everyone else gets null, not 0, so the list does not hint at them
      const canSeeCounts = await holdsPermission(
        fastify,
        request,
        'downloadsEdit',
      )
      const downloads = await downloadsRepository.findAll()
      return await Promise.all(
        downloads.map(async (download) => ({
          ...download,
          fetchCount: canSeeCounts ? download.fetchCount : null,
          fileSize: await getFileSize(download.filePath),
        })),
      )
    },
  )
}

export default routes
