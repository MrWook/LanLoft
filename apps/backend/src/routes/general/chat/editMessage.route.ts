import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  chatMessageParamsTypebox,
  chatMessageTypebox,
  editChatMessageBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import isChatActive from '../../../services/chat/isChatActive'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import assertNoDirectBlock from './helper/assertNoDirectBlock'
import loadConversationMessage from './helper/loadConversationMessage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Edit a chat message. Only its author may, and the mentions stay as they were sent',
    tags: ['chat'],
    params: chatMessageParamsTypebox,
    body: editChatMessageBody,
    response: {
      200: chatMessageTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.patch(
    '/:id/messages/:messageId',
    {
      schema,
      // Private messages are no admin record
      config: { isPermissionNeeded: true, name: 'chatWrite', audit: false },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { id, messageId } = request.params
      const body = request.body.body.trim()
      if (!body) {
        throw fastify.customErrors.paramsInvalid({ origin: 'chatWrite' })
      }

      const isActive = await isChatActive(fastify.db)
      if (!isActive) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      const { conversation, message } = await loadConversationMessage(
        fastify,
        id,
        messageId,
        userId,
      )
      if (message.authorId !== userId) {
        throw fastify.customErrors.accessDenied({ origin: 'chatWrite' })
      }
      if (message.deletedAt) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }
      await assertNoDirectBlock(fastify, conversation, userId)

      const messages = new ChatMessagesRepository(fastify.db)
      await messages.edit(message.id, body)
      const edited = await messages.toChatMessage(message.id)
      if (!edited) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      await publishChatEvent(fastify, conversation, {
        kind: 'message.edited',
        conversationId: conversation.id,
        message: edited,
      })
      return edited
    },
  )
}

export default routes
