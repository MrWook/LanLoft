import type { FastifyInstance } from 'fastify'
import {
  CHAT_MENTION_PATTERN,
  type ChatMessage,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'
import type { ChatConversationsTable } from '../../db/schema/chat/chatConversations'
import { NotificationKey } from '../notifications/messages'
import isChatActive from './isChatActive'

// Pushes a new message to the users who aren't looking at the chat: whoever has a socket open sees it live. The route
// calls it without awaiting, so it catches everything itself, as a rejection nobody handles would crash the process.
const pingChatMessage = async (
  fastify: FastifyInstance,
  conversation: Pick<ChatConversationsTable, 'id' | 'kind' | 'name'>,
  message: ChatMessage,
): Promise<void> => {
  try {
    const isActive = await isChatActive(fastify.db)
    if (!isActive) {
      return
    }

    // A chat room has too many users to push each message to, so only the mentioned ones hear of it
    const candidateIds =
      conversation.kind === ChatConversationKind.ROOM
        ? message.mentionedUserIds
        : await new ChatConversationsRepository(fastify.db).findMemberIds(
            conversation.id,
          )
    const others = candidateIds.filter((id) => id !== message.authorId)
    const blockerIds = await new ChatBlocksRepository(
      fastify.db,
    ).findBlockersOf(message.authorId, others)
    const recipientIds = others.filter(
      (id) =>
        !blockerIds.includes(id) && !fastify.liveUpdates.hasOpenSocket(id),
    )

    const mentionedIds = recipientIds.filter((id) =>
      message.mentionedUserIds.includes(id),
    )
    const otherIds = recipientIds.filter((id) => !mentionedIds.includes(id))
    const params = {
      author: message.authorNickname,
      // A direct message has no name, the author's is the one the recipient knows it by
      conversation: conversation.name ?? message.authorNickname,
      // The mention token is no text for a phone's lock screen
      text: message.body.replace(CHAT_MENTION_PATTERN, '@user'),
      conversationId: conversation.id,
    }
    if (mentionedIds.length) {
      await fastify.notifier.pushChat(
        mentionedIds,
        NotificationKey.CHAT_MENTION,
        params,
      )
    }
    if (otherIds.length) {
      await fastify.notifier.pushChat(
        otherIds,
        NotificationKey.CHAT_MESSAGE,
        params,
      )
    }
  } catch (error) {
    fastify.log.error(error, 'pushing a chat message failed')
  }
}

export default pingChatMessage
