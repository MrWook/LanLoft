import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatBlocksRepository from '../../../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository from '../../../../db/repository/chat/ChatConversations'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'

// A block hides the partner like a missing conversation, so nothing new may reach the other user of a direct message
// (a message, an edit, a reaction), whether the direct message is new or was there before the block.
const assertNoDirectBlock = async (
  fastify: FastifyInstance,
  conversation: Pick<ChatConversationsTable, 'id' | 'kind'>,
  userId: number,
): Promise<void> => {
  if (conversation.kind !== ChatConversationKind.DIRECT) {
    return
  }

  const memberIds = await new ChatConversationsRepository(
    fastify.db,
  ).findMemberIds(conversation.id)
  const partnerId = memberIds.find((memberId) => memberId !== userId)
  if (partnerId === undefined) {
    return
  }

  const isBlocked = await new ChatBlocksRepository(
    fastify.db,
  ).isBlockedEitherWay(userId, partnerId)
  if (isBlocked) {
    throw fastify.customErrors.notFound({ origin: 'chatWrite' })
  }
}

export default assertNoDirectBlock
