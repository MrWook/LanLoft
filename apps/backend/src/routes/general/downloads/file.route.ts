import fs from 'node:fs'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { removeDownloadsParamsSchema } from '@repo/shared/src/api/general/downloads/removeDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'
import isCountedRange from './helper/isCountedRange'
import { fileRateLimit } from './helper/downloadRateLimit'

// A header value of ASCII only: a quoted fallback for old clients and the UTF-8 form of RFC 5987 for the rest
const attachmentHeader = (filename: string) => {
  const fallback = filename.replace(/[^\x20-\x7e]|["\\]/g, '_')
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)}`
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Send the uploaded file of a download and count the fetch; a range that starts later counts nothing',
    tags: ['downloads'],
    params: removeDownloadsParamsSchema,
    response: {
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  // Public: the downloads page is open to guests
  fastify.get(
    '/:id/file',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'downloadsFile',
        rateLimit: fileRateLimit,
      },
    },
    async (request, reply) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)
      const download = await downloadsRepository.findById(request.params.id)
      const notFound = fastify.customErrors.notFound({
        origin: 'downloadsFile',
      })
      // A link download has no file to serve
      if (!download?.filePath || !download.filename) {
        throw notFound
      }
      // Checked before the count, so a file that is gone counts nothing
      const isFilePresent = await fs.promises
        .access(fastify.resolvePublicFile(download.filePath))
        .then(
          () => true,
          () => false,
        )
      if (!isFilePresent) {
        throw notFound
      }

      // A HEAD request only asks for the headers
      if (request.method !== 'HEAD' && isCountedRange(request.headers.range)) {
        await downloadsRepository.countFetch(download.id)
      }

      return reply
        .header('Content-Disposition', attachmentHeader(download.filename))
        .sendFile(
          download.filePath,
          fastify.config.APP_STATIC.uploadPaths.uploadPath,
        )
    },
  )
}

export default routes
