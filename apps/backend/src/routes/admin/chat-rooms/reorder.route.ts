import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  ChatConversationKind,
  chatRoomsReorderBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import findManagedRooms from './helper/findManagedRooms'

const ROUTE_NAME = 'chatRoomsManage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set the order of the chat rooms, the ids name every room that no feature owns',
    tags: ['chat'],
    body: chatRoomsReorderBody,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/order',
    { schema, config: { isPermissionNeeded: true, name: ROUTE_NAME } },
    async (request) => {
      const { ids } = request.body
      const rooms = await findManagedRooms(fastify)
      // A partial order would give two rooms the same position
      const isComplete =
        ids.length === rooms.length &&
        rooms.every((room) => ids.includes(room.id))
      if (!isComplete) {
        throw fastify.customErrors.paramsInvalid({ origin: ROUTE_NAME })
      }

      await new ChatConversationsRepository(fastify.db).reorderRooms(ids)
      for (const id of ids) {
        await publishChatEvent(
          fastify,
          { id, kind: ChatConversationKind.ROOM },
          { kind: 'conversation.changed', conversationId: id },
        )
      }
    },
  )
}

export default routes
