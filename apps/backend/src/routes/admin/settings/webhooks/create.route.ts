import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  createWebhookBodySchema,
  createWebhookResponseSchema,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../../db/repository/Webhooks'
import checkWebhookUrl from './helper/checkWebhookUrl'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a webhook that receives the chosen events',
    tags: ['settings'],
    body: createWebhookBodySchema,
    response: {
      200: createWebhookResponseSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/',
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
      await checkWebhookUrl(fastify, request.body.url, 'settingsWebhooksEdit')
      const id = await new WebhooksRepository(fastify.db).create(request.body)
      return { id }
    },
  )
}

export default routes
