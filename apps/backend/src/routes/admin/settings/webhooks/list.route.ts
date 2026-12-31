import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listWebhooksResponseSchema } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../../db/repository/Webhooks'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The webhooks with a hint of their URL and the number of their failed deliveries',
    tags: ['settings'],
    response: {
      200: listWebhooksResponseSchema,
    },
  }

  fastify.get(
    '/',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsWebhooksList',
      },
    },
    async () => await new WebhooksRepository(fastify.db).list(),
  )
}

export default routes
