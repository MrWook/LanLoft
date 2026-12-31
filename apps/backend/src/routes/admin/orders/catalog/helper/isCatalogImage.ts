import path from 'node:path'
import type { MultipartFile } from '@fastify/multipart'

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp']
const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']

// An uploaded image is served from the public folder, so only the formats a browser shows as a picture are accepted:
// both the extension, which decides what the static route answers with, and the content type the client sent must be
// on the list, an svg or html page would run its script on the origin of the app.
const isCatalogImage = ({ filename, mimetype }: MultipartFile): boolean =>
  IMAGE_EXTENSIONS.includes(path.extname(filename).toLowerCase()) &&
  IMAGE_MIME_TYPES.includes(mimetype.toLowerCase())

export default isCatalogImage
