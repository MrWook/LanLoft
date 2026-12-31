import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  chatConversationTypebox,
  openDirectBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository, {
  ChatMemberGone,
} from '../../../db/repository/chat/ChatConversations'
import isChatActive from '../../../services/chat/isChatActive'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import assertChatMembers from './helper/assertChatMembers'
import loadChatConversation from './helper/loadChatConversation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Open the direct message with a user, which is created on the first call and found again after that',
    tags: ['chat'],
    body: openDirectBody,
    response: {
      200: chatConversationTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/direct',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'chatWrite',
        // The audit log records room and group management, not who talks to whom
        audit: false,
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const partnerId = request.body.userId

      const isActive = await isChatActive(fastify.db)
      if (!isActive || partnerId === userId) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      await assertChatMembers(fastify, userId, [partnerId])
      const isBlocked = await new ChatBlocksRepository(
        fastify.db,
      ).isBlockedEitherWay(userId, partnerId)
      if (isBlocked) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      const conversation = await new ChatConversationsRepository(fastify.db)
        .findOrCreateDirect(userId, partnerId)
        .catch((error: unknown) => {
          // The partner was removed after the check above
          throw error instanceof ChatMemberGone
            ? fastify.customErrors.notFound({ origin: 'chatWrite' })
            : error
        })
      // Only the opener's other sockets learn of it: the partner learns of the direct message with its first chat
      // message, so opening one and writing nothing tells them nothing
      fastify.liveUpdates.sendToUsers([userId], {
        kind: 'conversation.changed',
        conversationId: conversation.id,
      })
      return await loadChatConversation(fastify, conversation.id, userId)
    },
  )
}

export default routes
