import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  listFailedWebhookDeliveriesResponseSchema,
  webhookParamsSchema,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../../db/repository/Webhooks'
import WebhookDeliveriesRepository from '../../../../db/repository/WebhookDeliveries'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The deliveries of a webhook that used all their attempts, with their last error',
    tags: ['settings'],
    params: webhookParamsSchema,
    response: {
      200: listFailedWebhookDeliveriesResponseSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/:id/failed',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsWebhooksList',
      },
    },
    async (request) => {
      const target = await new WebhooksRepository(fastify.db).findTarget(
        request.params.id,
      )
      if (target === null) {
        throw fastify.customErrors.webhookNotFound({
          origin: 'settingsWebhooksList',
        })
      }
      return await new WebhookDeliveriesRepository(fastify.db).listFailed(
        request.params.id,
      )
    },
  )
}

export default routes
