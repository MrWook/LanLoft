import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  downloadCategoryNameBodySchema,
  downloadCategorySchema,
} from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a download category at the end of the list',
    tags: ['downloads'],
    body: downloadCategoryNameBodySchema,
    response: {
      200: downloadCategorySchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'downloadsEdit',
        liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
      },
    },
    async (request) =>
      await new DownloadCategoriesRepository(fastify.db).create(
        request.body.name.trim(),
      ),
  )
}

export default routes
