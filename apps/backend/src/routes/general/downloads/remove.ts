import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import fs from 'fs'
import DownloadsRepository from '../../../db/repository/Downloads'
import FilesRepository from '../../../db/repository/Files'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const schema = {
  description: 'Remove downloads entry',
  tags: ['downloads'],
  params: Type.Object({
    id: Type.Number(),
  }),
  response: {
    200: emptyResponseTypebox,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.delete(
    '/downloads/:id',
    { schema, config: { isPermissionNeeded: true, name: 'downloadsDelete' } },
    async (request) => {
      const downloadsRepository = new DownloadsRepository(fastify.db)
      const filesRepository = new FilesRepository(fastify.db)

      const downloadData = await downloadsRepository.findById(request.params.id)
      if (!downloadData) {
        return
      }
      if (downloadData.filePath) {
        fs.rmSync(downloadData.filePath)
      }
      if (downloadData.imagePath) {
        fs.rmSync(downloadData.imagePath)
      }
      await filesRepository.remove(downloadData.fileId)
      await filesRepository.remove(downloadData.imageId)
      await downloadsRepository.remove(request.params.id)
    },
  )
}

export default routes
