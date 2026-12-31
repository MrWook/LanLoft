import type { FastifyInstance } from 'fastify'
import ChatConversationsRepository from '../../../../db/repository/chat/ChatConversations'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'

// Every route that reads or writes a conversation starts here: the repository's writes (the read marker, a new
// message) take whoever they are given, so the check that the user may read the conversation belongs before them. A
// conversation the user may not read looks like a missing one, for a moderator too.
const loadReadableConversation = async (
  fastify: FastifyInstance,
  conversationId: number,
  userId: number,
): Promise<ChatConversationsTable> => {
  const conversation = await new ChatConversationsRepository(
    fastify.db,
  ).findReadable(conversationId, userId)
  if (!conversation) {
    throw fastify.customErrors.notFound({ origin: 'chat' })
  }

  return conversation
}

export default loadReadableConversation
