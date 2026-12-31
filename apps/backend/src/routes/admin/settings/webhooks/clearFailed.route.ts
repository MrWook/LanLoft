import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { webhookParamsSchema } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../../db/repository/Webhooks'
import WebhookDeliveriesRepository from '../../../../db/repository/WebhookDeliveries'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Delete the failed deliveries of a webhook; the ones with attempts left stay',
    tags: ['settings'],
    params: webhookParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id/failed',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsWebhooksEdit',
      },
    },
    async (request) => {
      const target = await new WebhooksRepository(fastify.db).findTarget(
        request.params.id,
      )
      if (target === null) {
        throw fastify.customErrors.webhookNotFound({
          origin: 'settingsWebhooksEdit',
        })
      }
      await new WebhookDeliveriesRepository(fastify.db).clearFailed(
        request.params.id,
      )
      return {}
    },
  )
}

export default routes
