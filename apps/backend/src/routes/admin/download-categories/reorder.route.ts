import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { downloadCategoryOrderBodySchema } from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set the order of the download categories, the ids name every category',
    tags: ['downloads'],
    body: downloadCategoryOrderBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/order',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'downloadsEdit',
        liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
      },
    },
    async (request) => {
      const isReordered = await new DownloadCategoriesRepository(
        fastify.db,
      ).reorder(request.body.ids)
      if (!isReordered) {
        throw fastify.customErrors.downloadCategoryOrderMismatch({
          origin: 'downloadsEdit',
        })
      }
      return {}
    },
  )
}

export default routes
