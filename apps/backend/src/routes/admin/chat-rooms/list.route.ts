import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { chatRoomsPayloadTypebox } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import toChatRoom from './helper/toChatRoom'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the chat rooms in their order',
    tags: ['chat'],
    response: {
      200: chatRoomsPayloadTypebox,
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'chatRoomsManage' } },
    async () => {
      const rooms = await new ChatConversationsRepository(
        fastify.db,
      ).findRooms()
      return { rooms: rooms.map(toChatRoom) }
    },
  )
}

export default routes
