import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { chatRoomTypebox } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import {
  ChatConversationKind,
  chatRoomBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { auditRequest } from '../../../services/auditLog/auditContext'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import parseRoomName from './helper/parseRoomName'
import toChatRoom from './helper/toChatRoom'

const ROUTE_NAME = 'chatRoomsManage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a chat room at the end of the list',
    tags: ['chat'],
    body: chatRoomBody,
    response: {
      200: chatRoomTypebox,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    { schema, config: { isPermissionNeeded: true, name: ROUTE_NAME } },
    async (request) => {
      const name = parseRoomName(fastify, request.body.name, ROUTE_NAME)
      const conversations = new ChatConversationsRepository(fastify.db)
      const id = await conversations.createRoom(
        name,
        request.body.isReadOnly ?? false,
      )
      auditRequest(request, { targetId: id })
      await publishChatEvent(
        fastify,
        { id, kind: ChatConversationKind.ROOM },
        { kind: 'conversation.changed', conversationId: id },
      )

      const rooms = await conversations.findRooms()
      const room = rooms.find((candidate) => candidate.id === id)
      if (!room) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }
      return toChatRoom(room)
    },
  )
}

export default routes
