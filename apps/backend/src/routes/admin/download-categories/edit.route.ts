import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  downloadCategoryNameBodySchema,
  downloadCategoryParamsSchema,
} from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Rename a download category',
    tags: ['downloads'],
    params: downloadCategoryParamsSchema,
    body: downloadCategoryNameBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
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
      const isRenamed = await new DownloadCategoriesRepository(
        fastify.db,
      ).rename(request.params.id, request.body.name.trim())
      if (!isRenamed) {
        throw fastify.customErrors.notFound({ origin: 'downloadsEdit' })
      }
      return {}
    },
  )
}

export default routes
