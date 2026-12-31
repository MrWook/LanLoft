import type { FastifyInstance } from 'fastify'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository, {
  type Executor,
} from '../../db/repository/chat/ChatConversations'

// Removes the direct messages of a user and hands over or deletes their chat groups, which the delete of the user row
// can't do, as it only drops the memberships and clears the owner. The members are read first, as after the delete
// nothing says who they were. `remove` runs in the transaction of the user's delete (UsersRepository.remove's
// `beforeDelete`), after its refusals, so a refused delete leaves the chat; `announce` runs once that delete is done.
const prepareChatRemoval = async (fastify: FastifyInstance, userId: number) => {
  const repository = new ChatConversationsRepository(fastify.db)
  const conversations = await repository.findForUser(userId)
  const affected = conversations
    .filter((conversation) => conversation.kind !== ChatConversationKind.ROOM)
    .map((conversation) => ({
      conversationId: conversation.id,
      memberIds: conversation.memberIds.filter((id) => id !== userId),
    }))

  return {
    remove: async (executor: Executor) => {
      await repository.removeOfUser(userId, executor)
    },
    // Every conversation of the user loses a member or is gone, so each one is announced to the rest
    announce: () => {
      for (const { conversationId, memberIds } of affected) {
        fastify.liveUpdates.sendToUsers(memberIds, {
          kind: 'conversation.changed',
          conversationId,
        })
      }
    },
  }
}

export default prepareChatRemoval
