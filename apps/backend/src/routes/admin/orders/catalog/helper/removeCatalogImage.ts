import type { FastifyInstance } from 'fastify'
import FilesRepository from '../../../../../db/repository/Files'
import type { CatalogImage } from '../../../../../db/repository/OrderCatalog'

// Deletes the file and the files row of an image the item or bundle let go of; the file goes first, so a failed delete
// leaves a row that still points at it rather than a file nothing knows about
const removeCatalogImage = async (
  fastify: FastifyInstance,
  image: CatalogImage | null,
): Promise<void> => {
  if (!image?.imageId) {
    return
  }
  if (image.imagePath) {
    await fastify.removeFile(image.imagePath)
  }
  await new FilesRepository(fastify.db).remove(image.imageId)
}

export default removeCatalogImage
