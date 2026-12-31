import type { FastifyInstance } from 'fastify'
import ChatMessagesRepository from '../../../../db/repository/chat/ChatMessages'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'
import type { ChatMessagesTable } from '../../../../db/schema/chat/chatMessages'
import loadReadableConversation from './loadReadableConversation'

interface ConversationMessage {
  conversation: ChatConversationsTable
  message: ChatMessagesTable
}

// The message of a conversation the user may read. A message that belongs to another conversation looks like a missing
// one, so the ids of the URL can't be combined to reach a message of a conversation the user may not read.
const loadConversationMessage = async (
  fastify: FastifyInstance,
  conversationId: number,
  messageId: number,
  userId: number,
): Promise<ConversationMessage> => {
  const conversation = await loadReadableConversation(
    fastify,
    conversationId,
    userId,
  )
  const message = await new ChatMessagesRepository(fastify.db).findById(
    messageId,
  )
  if (message?.conversationId !== conversation.id) {
    throw fastify.customErrors.notFound({ origin: 'chat' })
  }

  return { conversation, message }
}

export default loadConversationMessage
