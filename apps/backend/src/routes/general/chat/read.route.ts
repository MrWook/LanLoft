import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  chatConversationParamsTypebox,
  markChatReadBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import loadConversationMessage from './helper/loadConversationMessage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Mark a conversation as read up to a message. The marker never moves backwards',
    tags: ['chat'],
    params: chatConversationParamsTypebox,
    body: markChatReadBody,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/read',
    {
      schema,
      // Reading is no write that anyone needs to trace
      config: { isPermissionNeeded: true, name: 'chatList', audit: false },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatList')
      const { id } = request.params
      const { conversation, message } = await loadConversationMessage(
        fastify,
        id,
        request.body.messageId,
        userId,
      )

      // The repository keeps the greatest id, so a late request of an older message changes nothing
      const isMarked = await new ChatConversationsRepository(
        fastify.db,
      ).markRead(conversation, userId, message.id)
      // A room deleted, or the reader's account removed, while the request was on its way has nothing left to read
      if (!isMarked) {
        throw fastify.customErrors.notFound({ origin: 'chat' })
      }
      // The reader's other devices and tabs lower their badge, nobody else learns what was read
      fastify.liveUpdates.sendToUsers([userId], {
        kind: 'conversation.read',
        conversationId: conversation.id,
        messageId: message.id,
      })
    },
  )
}

export default routes
