import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { chatPresencePayloadTypebox } from '@repo/shared/src/api/general/chat/chat.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The presence of every user who is not offline: online, away or playing',
    tags: ['chat'],
    response: {
      200: chatPresencePayloadTypebox,
    },
  }
  fastify.get(
    '/presence',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'chatList' },
    },
    async () => ({ presences: fastify.liveUpdates.presences() }),
  )
}

export default routes
