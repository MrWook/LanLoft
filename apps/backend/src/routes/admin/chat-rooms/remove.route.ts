import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { chatRoomParamsTypebox } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { auditRequest } from '../../../services/auditLog/auditContext'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import findManagedRooms from './helper/findManagedRooms'

const ROUTE_NAME = 'chatRoomsManage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Delete a chat room that no feature owns, with its messages. Any room may go, the last one too',
    tags: ['chat'],
    params: chatRoomParamsTypebox,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: ROUTE_NAME } },
    async (request) => {
      const { id } = request.params
      const rooms = await findManagedRooms(fastify)
      if (!rooms.some((room) => room.id === id)) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }

      const { isRemoved, isAnnouncementsRoomCleared } =
        await new ChatConversationsRepository(fastify.db).removeRoom(id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }
      // The settings page shows the announcement room, so it learns that the removed room is no longer it.
      if (isAnnouncementsRoomCleared) {
        fastify.liveUpdates.publish([LiveUpdateTopic.SETTINGS])
      }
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
