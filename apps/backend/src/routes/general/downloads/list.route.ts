import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import DownloadsRepository from '../../../db/repository/Downloads'

const schema = {
  description: 'List downloads',
  tags: ['downloads'],
  response: {
    200: Type.Array(
      Type.Object({
        id: Type.Number(),
        name: Type.String(),
        filePath: Type.String(),
        imagePath: Type.String(),
        fileName: Type.String(),
        imageName: Type.String(),
      }),
    ),
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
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
