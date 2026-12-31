import type { FastifyInstance, FastifyRequest } from 'fastify'
import ChatMessagesRepository from '../../../../db/repository/chat/ChatMessages'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'
import type { ChatMessagesTable } from '../../../../db/schema/chat/chatMessages'
import isChatActive from '../../../../services/chat/isChatActive'
import assertNoDirectBlock from './assertNoDirectBlock'
import canPinInConversation from './canPinInConversation'
import loadReadableConversation from './loadReadableConversation'

interface PinTarget {
  conversation: ChatConversationsTable
  message: ChatMessagesTable
}

// What the pin and unpin routes share. The URL names only the message, so its conversation is read from the row, and
// the chat must be active and the viewer must be able to read that conversation or the message looks like a missing one. A viewer who reads it but
// may not pin there is refused.
const loadPinTarget = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  messageId: number,
  userId: number,
): Promise<PinTarget> => {
  const isActive = await isChatActive(fastify.db)
  if (!isActive) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  const message = await new ChatMessagesRepository(fastify.db).findById(
    messageId,
  )
  if (!message) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  const conversation = await loadReadableConversation(
    fastify,
    message.conversationId,
    userId,
  )
  const isAllowed = await canPinInConversation(fastify, request, conversation)
  if (!isAllowed) {
    throw fastify.customErrors.accessDenied({ origin: 'chatWrite' })
  }

  await assertNoDirectBlock(fastify, conversation, userId)

  return { conversation, message }
}

export default loadPinTarget
