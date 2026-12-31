import type { FastifyInstance } from 'fastify'
import FilesRepository from '../../../../db/repository/Files'
import type { SponsorLogo } from '../../../../db/repository/Sponsors'

// Deletes the file and the files row of a logo the sponsor let go of; the row comes second, so a failed delete of the
// file leaves the row that names it
const removeSponsorLogo = async (
  fastify: FastifyInstance,
  logo: SponsorLogo | null,
): Promise<void> => {
  if (!logo) {
    return
  }
  await fastify.removeFile(logo.filePath)
  await new FilesRepository(fastify.db).remove(logo.id)
}

export default removeSponsorLogo
