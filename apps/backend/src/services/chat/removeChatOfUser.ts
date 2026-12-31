import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'

// Removes the direct messages of a user and hands over or deletes their chat groups, which the delete of the user row
// can't do, as it only drops the memberships and clears the owner. Run before the delete of the user. Returns what
// tells the other members afterwards: the conversations lose a member, or are gone altogether. The members are read
// before, as after the delete nothing says who they were.
const removeChatOfUser = async (fastify: FastifyInstance, userId: number) => {
  const repository = new ChatConversationsRepository(fastify.db)
  const conversations = await repository.findForUser(userId)
  const affected = conversations
    .filter((conversation) => conversation.kind !== ChatConversationKind.ROOM)
    .map((conversation) => ({
      conversationId: conversation.id,
      memberIds: conversation.memberIds.filter((id) => id !== userId),
    }))
  const removedIds = new Set(await repository.removeOfUser(userId))

  // A refused delete of the user leaves their memberships, so only the conversations that went are announced then
  return (isUserRemoved: boolean) => {
    for (const { conversationId, memberIds } of affected) {
      if (isUserRemoved || removedIds.has(conversationId)) {
        fastify.liveUpdates.sendToUsers(memberIds, {
          kind: 'conversation.changed',
          conversationId,
        })
      }
    }
  }
}

export default removeChatOfUser
