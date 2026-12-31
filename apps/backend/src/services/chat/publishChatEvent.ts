import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'
import type { ChatConversationsTable } from '../../db/schema/chat/chatConversations'

// A chat room goes to every socket that may list the chat, any other conversation only to its members' sockets
const publishChatEvent = async (
  fastify: FastifyInstance,
  conversation: Pick<ChatConversationsTable, 'id' | 'kind'>,
  event: ChatEvent,
): Promise<void> => {
  if (conversation.kind === ChatConversationKind.ROOM) {
    fastify.liveUpdates.sendToHolders('chatList', event)
    return
  }

  const memberIds = await new ChatConversationsRepository(
    fastify.db,
  ).findMemberIds(conversation.id)
  fastify.liveUpdates.sendToUsers(memberIds, event)
}

export default publishChatEvent
