import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'
import loadReadableConversation from './loadReadableConversation'

// Only a chat group is edited or left by hand: a room and a feature's conversation belong to the admin or the feature,
// and a direct message ends with its users. A non-member gets the notFound of a conversation they can't read.
const loadOwnGroup = async (
  fastify: FastifyInstance,
  groupId: number,
  userId: number,
): Promise<ChatConversationsTable> => {
  const conversation = await loadReadableConversation(fastify, groupId, userId)
  if (
    conversation.kind !== ChatConversationKind.GROUP ||
    conversation.ownerFeature !== null
  ) {
    throw fastify.customErrors.accessDenied({ origin: 'chatWrite' })
  }

  return conversation
}

export default loadOwnGroup
