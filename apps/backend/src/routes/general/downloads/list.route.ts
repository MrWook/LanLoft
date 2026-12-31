import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import DownloadsRepository from '../../../db/repository/Downloads'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List downloads',
    tags: ['downloads'],
    response: {
      200: listDownloadsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'downloadsList' } },
    async () => {
      const downloadsRepository = new DownloadsRepository(fastify.db)

      return await downloadsRepository.findAll()
    },
  )
}

export default routes
