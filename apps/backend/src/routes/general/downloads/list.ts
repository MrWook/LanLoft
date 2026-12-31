import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { createSelectSchema } from 'drizzle-typebox'
import downloadsTable from '../../../db/schema/independent/downloads'
import DownloadsRepository from '../../../db/repository/Downloads'
import filesTable from '../../../db/schema/independent/files'

const schema = {
  description: 'List downloads',
  tags: ['downloads'],
  response: {
    200: Type.Array(
      Type.Composite([
        createSelectSchema(downloadsTable),
        createSelectSchema(filesTable),
      ]),
    ),
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/downloads',
    { schema, config: { isPermissionNeeded: false, name: 'downloadsList' } },
    async () => {
      const downloadsRepository = new DownloadsRepository(fastify.db)

      return await downloadsRepository.findAll()
    },
  )
}

export default routes
