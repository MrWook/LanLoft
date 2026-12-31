import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { chatPinParamsTypebox } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { CHAT_MODERATE_PERMISSION } from './helper/canModerateChat'
import loadPinTarget from './helper/loadPinTarget'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Unpin a chat message. Who may pin in the conversation may unpin',
    tags: ['chat'],
    params: chatPinParamsTypebox,
    response: {
      204: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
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
    async (request, reply) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { conversation, message } = await loadPinTarget(
        fastify,
        request,
        request.params.id,
        userId,
      )

      // A message that has no pin is what the caller wanted already, so nobody hears of it
      const isUnpinned = await new ChatPinsRepository(fastify.db).unpin(
        message.id,
      )
      if (isUnpinned) {
        await publishChatEvent(fastify, conversation, {
          kind: 'message.unpinned',
          conversationId: conversation.id,
          messageId: message.id,
        })
      }
      return reply.code(204).send(null)
    },
  )
}

export default routes
