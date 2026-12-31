import type { FastifyInstance } from 'fastify'
import type { ChatConversation } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../../db/repository/chat/ChatConversations'

// The conversation as the viewer's sidebar shows it, with their unread counts and markers
const loadChatConversation = async (
  fastify: FastifyInstance,
  conversationId: number,
  userId: number,
): Promise<ChatConversation> => {
  const conversations = await new ChatConversationsRepository(
    fastify.db,
  ).findForUser(userId)
  const conversation = conversations.find(
    (entry) => entry.id === conversationId,
  )
  if (!conversation) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  return conversation
}

export default loadChatConversation
