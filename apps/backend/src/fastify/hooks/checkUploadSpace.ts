import type { FastifyRequest } from 'fastify'
import {
  readDiskSpace,
  storageReserve,
  type StatFs,
} from '../../services/storage/storageUsage'

// Refuses an upload that would leave less than the reserve free on the disk of the uploads. It is an onRequest hook of
// the route, as the multipart plugin writes the files to disk in its preValidation hook, which runs before every hook
// that comes after it, so only an onRequest hook refuses before a byte is stored. A request without a Content-Length
// (a chunked one) passes, as the stream that runs out of space is cleaned up like any other failed upload.
export const createCheckUploadSpace =
  (statfs?: StatFs) =>
  async (request: FastifyRequest): Promise<void> => {
    const header = request.headers['content-length']
    if (header === undefined) {
      return
    }
    const size = Number(header)
    if (!Number.isFinite(size)) {
      return
    }
    const { free, total } = await readDiskSpace(
      request.server.config.APP_STATIC.uploadPaths.uploadPath,
      statfs,
    )
    if (size + storageReserve(total) > free) {
      throw request.server.customErrors.storageFull({
        origin: request.routeOptions.config.name,
      })
    }
  }

const checkUploadSpace = createCheckUploadSpace()

export default checkUploadSpace
