import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { FeatureGroupChange } from './syncFeatureGroup'
import isChatActive from './isChatActive'
import publishChatEvent from './publishChatEvent'

// Tells the members of a feature group, the ones a sync added and the ones it took out that their conversations
// changed, as the members who stay show the member count and the mentions. It runs after the transaction committed. A
// removed user is no member any more, so the ids go straight to their sockets.
const publishFeatureGroupChange = (
  fastify: FastifyInstance,
  change: FeatureGroupChange,
): void => {
  if (change.conversationId === null) {
    return
  }
  fastify.liveUpdates.sendToUsers(
    [...new Set([...change.memberIds, ...change.added, ...change.removed])],
    {
      kind: 'conversation.changed',
      conversationId: change.conversationId,
    },
  )
}

// A renamed group tells its members, but only while the chat is active, as the rename itself ignores the chat. The
// rename is committed by now, so a failed publish is logged and does not turn the request into an error.
export const publishFeatureGroupRename = async (
  fastify: FastifyInstance,
  conversationId: number | null,
): Promise<void> => {
  if (conversationId === null) {
    return
  }
  try {
    const isActive = await isChatActive(fastify.db)
    if (!isActive) {
      return
    }
    await publishChatEvent(
      fastify,
      { id: conversationId, kind: ChatConversationKind.GROUP },
      { kind: 'conversation.changed', conversationId },
    )
  } catch (error) {
    fastify.log.warn(
      { err: error, conversationId },
      'could not tell the feature group about its rename',
    )
  }
}

export default publishFeatureGroupChange
