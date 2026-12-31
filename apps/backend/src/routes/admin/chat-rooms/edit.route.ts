import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { chatRoomParamsTypebox } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import {
  ChatConversationKind,
  chatRoomBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { auditRequest } from '../../../services/auditLog/auditContext'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import findManagedRooms from './helper/findManagedRooms'
import parseRoomName from './helper/parseRoomName'

const ROUTE_NAME = 'chatRoomsManage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Rename a chat room that no feature owns',
    tags: ['chat'],
    params: chatRoomParamsTypebox,
    body: chatRoomBody,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: ROUTE_NAME } },
    async (request) => {
      const { id } = request.params
      const name = parseRoomName(fastify, request.body.name, ROUTE_NAME)
      const rooms = await findManagedRooms(fastify)
      if (!rooms.some((room) => room.id === id)) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }

      await new ChatConversationsRepository(fastify.db).renameRoom(id, name)
      auditRequest(request, { targetId: id })
      await publishChatEvent(
        fastify,
        { id, kind: ChatConversationKind.ROOM },
        { kind: 'conversation.changed', conversationId: id },
      )
    },
  )
}

export default routes
