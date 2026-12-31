import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  ChatConversationKind,
  chatMessageParamsTypebox,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
import { auditRequest } from '../../../services/auditLog/auditContext'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import canModerateChat, {
  CHAT_MODERATE_PERMISSION,
} from './helper/canModerateChat'
import loadConversationMessage from './helper/loadConversationMessage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Delete a chat message, which leaves a placeholder. Its author may, and in a chat room a moderator',
    tags: ['chat'],
    params: chatMessageParamsTypebox,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id/messages/:messageId',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'chatWrite',
        // Private messages are no admin record, only a moderator's delete is audited, below
        audit: false,
        checkedPermissions: [CHAT_MODERATE_PERMISSION],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { id, messageId } = request.params
      const { conversation, message } = await loadConversationMessage(
        fastify,
        id,
        messageId,
        userId,
      )

      // A chat group or a direct message has no moderator: only a room is open to the whole party
      if (message.authorId !== userId) {
        const isModerator =
          conversation.kind === ChatConversationKind.ROOM &&
          (await canModerateChat(fastify.db, request.user))
        if (!isModerator) {
          throw fastify.customErrors.accessDenied({ origin: 'chatWrite' })
        }
        // The route belongs to the attendees, but a moderator deleting someone else's message is staff doing it.
        auditRequest(request, { targetId: message.id, scope: 'staff' })
      }

      // A second delete finds the placeholder already, which is what the caller wanted
      if (message.deletedAt) {
        return
      }

      await new ChatMessagesRepository(fastify.db).softDelete(message.id)
      await publishChatEvent(fastify, conversation, {
        kind: 'message.deleted',
        conversationId: conversation.id,
        messageId: message.id,
      })

      // Soft delete keeps the row, so the cascade of the foreign key doesn't remove the pin of a placeholder
      const wasPinned = await new ChatPinsRepository(fastify.db).unpin(
        message.id,
      )
      if (wasPinned) {
        await publishChatEvent(fastify, conversation, {
          kind: 'message.unpinned',
          conversationId: conversation.id,
          messageId: message.id,
        })
      }
    },
  )
}

export default routes
