import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { downloadCategoryParamsSchema } from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Delete a download category; its downloads stay and keep no category',
    tags: ['downloads'],
    params: downloadCategoryParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'downloadsEdit',
        liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
      },
    },
    async (request) => {
      const isRemoved = await new DownloadCategoriesRepository(
        fastify.db,
      ).remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'downloadsEdit' })
      }
      return {}
    },
  )
}

export default routes
