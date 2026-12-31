import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listDownloadCategoriesPayloadSchema } from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the download categories in their order',
    tags: ['downloads'],
    response: {
      200: listDownloadCategoriesPayloadSchema,
    },
  }

  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'downloadsEdit' },
    },
    async () => await new DownloadCategoriesRepository(fastify.db).findAll(),
  )
}

export default routes
