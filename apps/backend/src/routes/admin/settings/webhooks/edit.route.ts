import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  editWebhookBodySchema,
  webhookParamsSchema,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../../db/repository/Webhooks'
import checkWebhookUrl from './helper/checkWebhookUrl'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Change a webhook; without a URL it keeps the stored one, which the admin area never gets back',
    tags: ['settings'],
    params: webhookParamsSchema,
    body: editWebhookBodySchema,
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
        name: 'settingsWebhooksEdit',
        // the URL of a webhook is its secret: whoever knows it can post to the channel
        auditSecretKeys: ['url'],
      },
    },
    async (request) => {
      if (request.body.url !== undefined) {
        await checkWebhookUrl(fastify, request.body.url, 'settingsWebhooksEdit')
      }
      const isUpdated = await new WebhooksRepository(fastify.db).update(
        request.params.id,
        request.body,
      )
      if (!isUpdated) {
        throw fastify.customErrors.webhookNotFound({
          origin: 'settingsWebhooksEdit',
        })
      }
      return {}
    },
  )
}

export default routes
