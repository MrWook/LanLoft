import type { FastifyReply } from 'fastify'
import path from 'node:path'

// the formats a browser only ever shows as a picture, an svg can run a script
const INLINE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif']

// The setHeaders of the static route. An upload is served from the origin of the API, where an uploaded html page or
// script would run with the viewer's cookie: the sandbox keeps it from running a script, and anything but a picture is
// downloaded rather than opened. The shipped assets are left as they are.
const createUploadHeaders =
  (uploadPath: string) => (reply: FastifyReply, filePath: string) => {
    if (!filePath.startsWith(`${uploadPath}${path.sep}`)) {
      return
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
