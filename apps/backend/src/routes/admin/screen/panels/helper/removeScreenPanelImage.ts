import type { FastifyInstance } from 'fastify'
import FilesRepository from '../../../../../db/repository/Files'
import type { ScreenPanelImage } from '../../../../../db/repository/ScreenPanels'

// Deletes the file and the files row of an image the panel let go of; the row comes second, so a failed delete of the
// file leaves the row that names it
const removeScreenPanelImage = async (
  fastify: FastifyInstance,
  image: ScreenPanelImage | null,
): Promise<void> => {
  if (!image) {
    return
  }
  await fastify.removeFile(image.filePath)
  await new FilesRepository(fastify.db).remove(image.id)
}

export default removeScreenPanelImage
