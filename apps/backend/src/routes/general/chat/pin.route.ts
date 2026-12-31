import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  chatPinParamsTypebox,
  chatPinTypebox,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { CHAT_MODERATE_PERMISSION } from './helper/canModerateChat'
import loadPinTarget from './helper/loadPinTarget'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Pin a chat message, at most 5 per conversation. In a chat room a moderator may, in a chat group its owner and in a direct message either person',
    tags: ['chat'],
    params: chatPinParamsTypebox,
    response: {
      200: chatPinTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/messages/:id/pin',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'chatWrite',
        // Private messages are no admin record
        audit: false,
        checkedPermissions: [CHAT_MODERATE_PERMISSION],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { conversation, message } = await loadPinTarget(
        fastify,
        request,
        request.params.id,
        userId,
      )
      // A deleted message is a placeholder with no text to show in the bar
      if (message.deletedAt) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      const pins = new ChatPinsRepository(fastify.db)
      const result = await pins.pin(conversation.id, message.id, userId)
      // The message was deleted, or the pinner removed, after the checks above.
      if (result === 'deleted' || result === 'notFound') {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }
      if (result === 'limit') {
        throw fastify.customErrors.chatPinLimit({ origin: 'chatWrite' })
      }

      const stored = await pins.findForConversation(conversation.id)
      const pin = stored.find((entry) => entry.messageId === message.id)
      if (!pin) {
        // The message was deleted and unpinned between the pin and this read
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      // Pinning a pinned message changes nothing, so nobody needs to hear of it
      if (result === 'pinned') {
        await publishChatEvent(fastify, conversation, {
          kind: 'message.pinned',
          conversationId: conversation.id,
          pin,
        })
      }
      return pin
    },
  )
}

export default routes
