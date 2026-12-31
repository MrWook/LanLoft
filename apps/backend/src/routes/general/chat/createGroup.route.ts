import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  chatConversationTypebox,
  createChatGroupBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository, {
  ChatMemberGone,
} from '../../../db/repository/chat/ChatConversations'
import isChatActive from '../../../services/chat/isChatActive'
import { auditRequest } from '../../../services/auditLog/auditContext'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import assertChatMembers from './helper/assertChatMembers'
import loadChatConversation from './helper/loadChatConversation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Create a chat group with the given attendees, who are its members next to its creator, the owner',
    tags: ['chat'],
    body: createChatGroupBody,
    response: {
      200: chatConversationTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/groups',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'chatWrite' },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const name = request.body.name.trim()
      const { memberIds } = request.body
      if (!name) {
        throw fastify.customErrors.paramsInvalid({ origin: 'chatWrite' })
      }

      const isActive = await isChatActive(fastify.db)
      if (!isActive) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      await assertChatMembers(fastify, userId, memberIds)
      const conversations = new ChatConversationsRepository(fastify.db)
      const id = await conversations
        .createGroup(userId, name, memberIds)
        .catch((error: unknown) => {
          // A member was removed after the check above
          throw error instanceof ChatMemberGone
            ? fastify.customErrors.notFound({ origin: 'chatWrite' })
            : error
        })
      auditRequest(request, { targetId: id })

      const members = await conversations.findMemberIds(id)
      fastify.liveUpdates.sendToUsers(members, {
        kind: 'conversation.changed',
        conversationId: id,
      })
      return await loadChatConversation(fastify, id, userId)
    },
  )
}

export default routes
