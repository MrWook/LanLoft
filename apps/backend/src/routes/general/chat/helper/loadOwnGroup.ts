import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'
import loadReadableConversation from './loadReadableConversation'

// Only a chat group is edited or left by hand: a room belongs to the admin and a direct message ends with its users. The
// members of a group that a feature owns follow its team or search, so only leaving it is allowed. A non-member gets the
// notFound of a conversation they can't read.
const loadOwnGroup = async (
  fastify: FastifyInstance,
  groupId: number,
  userId: number,
  options: { readonly isFeatureGroupAllowed: boolean } = {
    isFeatureGroupAllowed: false,
  },
): Promise<ChatConversationsTable> => {
  const conversation = await loadReadableConversation(fastify, groupId, userId)
  if (conversation.kind !== ChatConversationKind.GROUP) {
    throw fastify.customErrors.accessDenied({ origin: 'chatWrite' })
  }
  if (conversation.ownerFeature !== null && !options.isFeatureGroupAllowed) {
    throw fastify.customErrors.chatFeatureGroup({ origin: 'chatWrite' })
  }

  return conversation
}

export default loadOwnGroup
