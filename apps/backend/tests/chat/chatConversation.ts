import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type ChatConversationsRepository from '../../src/db/repository/chat/ChatConversations'

type FoundConversation = Awaited<
  ReturnType<ChatConversationsRepository['findForUser']>
>[number]

// A conversation as findForUser returns it, for the specs that only look at its kind and members
const chatConversation = (
  id: number,
  kind: ChatConversationKind,
  memberIds: number[],
): FoundConversation => ({
  id,
  kind,
  name: kind === ChatConversationKind.DIRECT ? null : `conversation ${id}`,
  partnerId: null,
  ownerId: null,
  isFeatureOwned: false,
  isReadOnly: false,
  ownerFeature: null,
  memberIds,
  unreadCount: 0,
  mentionCount: 0,
  lastMessageId: null,
  lastReadMessageId: null,
})

export default chatConversation
