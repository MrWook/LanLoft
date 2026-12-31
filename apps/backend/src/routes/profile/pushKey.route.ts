import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { pushKeyPayloadSchema } from '@repo/shared/src/api/profile/push.schema'
import getVapidConfig from '../../services/notifications/getVapidConfig'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The public VAPID key a browser subscribes to push with, null while push is not set up',
    tags: ['Profile'],
    response: {
      200: pushKeyPayloadSchema,
    },
  }

  fastify.get(
    '/push',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'profilePushKey' },
    },
    async () => ({
      publicKey: getVapidConfig(fastify.config)?.publicKey ?? null,
    }),
  )
}

export default routes
