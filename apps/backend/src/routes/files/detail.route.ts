import fs from 'fs'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  detailFileParamsSchema,
  detailFilePayloadSchema,
} from '@repo/shared/src/api/files/detailFile.schema'
import FilesRepository from '../../db/repository/Files'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Get files details',
    tags: ['files'],
    params: detailFileParamsSchema,
    response: {
      200: detailFilePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:name',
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
      const fileExists = fs.existsSync(fastify.resolvePublicFile(file.filePath))
      if (!fileExists) {
        throw notFoundError
      }

      return reply.sendFile(
        file.filePath,
        fastify.config.APP_STATIC.publicPaths.publicPath,
      )
    },
  )
}

export default routes
