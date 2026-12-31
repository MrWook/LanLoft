import fs from 'fs'
import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import FilesRepository from '../../../db/repository/Files'
import { selectFilesSchema } from '../../../db/schema/independent/files'

const schema = {
  description: 'Get files details',
  tags: ['files'],
  params: Type.Object({
    name: Type.String(),
  }),
  response: {
    200: selectFilesSchema,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/files/:name',
    { schema, config: { isPermissionNeeded: false, name: 'filesDetails' } },
    async (request, reply) => {
      const filesRepository = new FilesRepository(fastify.db)

      const file = await filesRepository.findByName(request.params.name)
      const notFoundError = fastify.customErrors.notFound({
        origin: 'filesDetails',
      })
      if (!file) {
        throw notFoundError
      }
      const fileExists = fs.existsSync(file.filePath)
      if (!fileExists) {
        throw notFoundError
      }

      return reply.sendFile(`files/${file.name}`)
    },
  )
}

export default routes
