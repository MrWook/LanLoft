import type { FastifyInstance, FastifyRequest } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'
import canModerateChat from './canModerateChat'

// A room is pinned in by its moderators, a chat group by its owner (a group that a feature owns has none, so nobody
// pins there) and a direct message by either person. The routes load the conversation through
// loadReadableConversation first, which is what makes the two people the only ones who reach a direct message.
const canPinInConversation = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  conversation: Pick<ChatConversationsTable, 'kind' | 'ownerId'>,
): Promise<boolean> => {
  switch (conversation.kind) {
    case ChatConversationKind.ROOM:
      return await canModerateChat(fastify.db, request.user)
    case ChatConversationKind.GROUP:
      return (
        conversation.ownerId !== null &&
        conversation.ownerId === request.user?.userId
      )
    case ChatConversationKind.DIRECT:
      return true
    default: {
      const unreachable: never = conversation.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unreachable)}`)
    }
  }
}

export default canPinInConversation
