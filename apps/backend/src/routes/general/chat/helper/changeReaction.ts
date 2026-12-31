import type { FastifyInstance } from 'fastify'
import { CHAT_EMOJI_MAX_BYTES } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMessagesRepository, {
  type ChatReactionResult,
} from '../../../../db/repository/chat/ChatMessages'
import isChatActive from '../../../../services/chat/isChatActive'
import publishChatEvent from '../../../../services/chat/publishChatEvent'
import assertNoDirectBlock from './assertNoDirectBlock'
import loadConversationMessage from './loadConversationMessage'

interface ReactionTarget {
  conversationId: number
  messageId: number
  userId: number
  emoji: string
}

// What the two reaction routes share: the checks, the change and the event with the whole set of the message. The
// change is told what to do with the repository, as only the add can be refused.
const changeReaction = async (
  fastify: FastifyInstance,
  { conversationId, messageId, userId, emoji }: ReactionTarget,
  change: (
    messages: ChatMessagesRepository,
  ) => Promise<ChatReactionResult | 'removed'>,
): Promise<void> => {
  // The schema bounds the characters, but one emoji takes up to four bytes each
  if (Buffer.byteLength(emoji) > CHAT_EMOJI_MAX_BYTES) {
    throw fastify.customErrors.paramsInvalid({ origin: 'chatWrite' })
  }

  const isActive = await isChatActive(fastify.db)
  if (!isActive) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  const { conversation, message } = await loadConversationMessage(
    fastify,
    conversationId,
    messageId,
    userId,
  )
  if (message.deletedAt) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  await assertNoDirectBlock(fastify, conversation, userId)

  const messages = new ChatMessagesRepository(fastify.db)
  const result = await change(messages)
  if (result === 'limit') {
    throw fastify.customErrors.chatReactionLimit({ origin: 'chatWrite' })
  }
  // The reactor or the message was removed after the checks above.
  if (result === 'notFound') {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }

  const reactions = await messages.findReactions(message.id)
  await publishChatEvent(fastify, conversation, {
    kind: 'reactions.changed',
    conversationId: conversation.id,
    messageId: message.id,
    reactions,
  })
}

export default changeReaction
