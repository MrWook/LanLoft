import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { pushKeyPayloadSchema } from '@repo/shared/src/api/profile/push.schema'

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
    // Read from the notifications plugin, which leaves it null for keys that are missing or that web-push refused
    async () => ({ publicKey: fastify.pushPublicKey }),
  )
}

export default routes
