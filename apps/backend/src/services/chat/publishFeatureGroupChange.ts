import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { FeatureGroupChange } from './syncFeatureGroup'
import isChatActive from './isChatActive'
import publishChatEvent from './publishChatEvent'

// Tells the users a sync added to a feature group or took out of it that their conversations changed. It runs after
// the transaction committed. A removed user is no member any more, so the ids go straight to their sockets.
const publishFeatureGroupChange = (
  fastify: FastifyInstance,
  change: FeatureGroupChange,
): void => {
  if (change.conversationId === null) {
    return
  }
  fastify.liveUpdates.sendToUsers([...change.added, ...change.removed], {
    kind: 'conversation.changed',
    conversationId: change.conversationId,
  })
}

// A renamed group tells its members, but only while the chat is active, as the rename itself ignores the chat.
export const publishFeatureGroupRename = async (
  fastify: FastifyInstance,
  conversationId: number | null,
): Promise<void> => {
  if (conversationId === null) {
    return
  }
  const isActive = await isChatActive(fastify.db)
  if (!isActive) {
    return
  }
  await publishChatEvent(
    fastify,
    { id: conversationId, kind: ChatConversationKind.GROUP },
    { kind: 'conversation.changed', conversationId },
  )
}

export default publishFeatureGroupChange
