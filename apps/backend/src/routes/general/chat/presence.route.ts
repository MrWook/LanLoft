import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { chatPresencePayloadTypebox } from '@repo/shared/src/api/general/chat/chat.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The users who have a live-updates socket open, so the chat can show who is online',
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
    async () => ({ userIds: fastify.liveUpdates.onlineUserIds() }),
  )
}

export default routes
