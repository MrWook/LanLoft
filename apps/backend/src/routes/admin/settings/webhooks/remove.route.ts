import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { webhookParamsSchema } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../../db/repository/Webhooks'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Delete a webhook and the deliveries it still has',
    tags: ['settings'],
    params: webhookParamsSchema,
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
        name: 'settingsWebhooksEdit',
      },
    },
    async (request) => {
      const isRemoved = await new WebhooksRepository(fastify.db).remove(
        request.params.id,
      )
      if (!isRemoved) {
        throw fastify.customErrors.webhookNotFound({
          origin: 'settingsWebhooksEdit',
        })
      }
      return {}
    },
  )
}

export default routes
