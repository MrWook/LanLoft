import type { FastifyReply } from 'fastify'
import path from 'node:path'
import type { UploadPaths } from './env'

// the formats a browser only ever shows as a picture, an svg can run a script
const INLINE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif']

// An image is stored under a name with a random suffix that no other upload gets again (createFile.ts), so the browser
// keeps it instead of asking for every view whether it changed. A download's name comes back once it was deleted.
const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable'

// The setHeaders of the static route. An upload is served from the origin of the API, where an uploaded html page or
// script would run with the viewer's cookie: the sandbox keeps it from running a script, and anything but a picture is
// downloaded rather than opened. The shipped assets are left as they are.
const createUploadHeaders =
  ({
    uploadPath,
    imagesPath,
  }: Pick<UploadPaths, 'uploadPath' | 'imagesPath'>) =>
  (reply: FastifyReply, filePath: string) => {
    if (!filePath.startsWith(`${uploadPath}${path.sep}`)) {
      return
    }
    if (filePath.startsWith(`${imagesPath}${path.sep}`)) {
      reply.header('cache-control', IMAGE_CACHE_CONTROL)
    }
    // helmet set its policy on the raw response already, the sandbox is added to it
    const policy = reply.raw.getHeader('content-security-policy')
    reply.header(
      'content-security-policy',
      typeof policy === 'string' ? `${policy};sandbox` : 'sandbox',
    )
    if (!INLINE_EXTENSIONS.includes(path.extname(filePath).toLowerCase())) {
      reply.header('content-disposition', 'attachment')
    }
  }

export default createUploadHeaders
