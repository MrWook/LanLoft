import fs from 'fs'
import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import FilesRepository from '../../../db/repository/Files'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const schema = {
  description: 'Remove files entry',
  tags: ['files'],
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
    '/files/:id',
    { schema, config: { isPermissionNeeded: true, name: 'filesDelete' } },
    async (request) => {
      const filesRepository = new FilesRepository(fastify.db)
      const file = await filesRepository.findById(request.params.id)
      if (file) {
        fs.rmSync(file.filePath)
        await filesRepository.remove(request.params.id)
      }
    },
  )
}

export default routes
