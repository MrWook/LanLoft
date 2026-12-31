import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  CHAT_PAGE_LIMIT,
  chatConversationParamsTypebox,
  chatMessagesPayloadTypebox,
  chatMessagesQuery,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import ChatPinsRepository from '../../../db/repository/chat/ChatPins'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import loadReadableConversation from './helper/loadReadableConversation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'A page of the messages of a conversation, oldest first: `before` for scrolling up, `after` for catching up, `around` for the page that holds a message',
    tags: ['chat'],
    params: chatConversationParamsTypebox,
    querystring: chatMessagesQuery,
    response: {
      200: chatMessagesPayloadTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:id/messages',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'chatList' },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatList')
      const { id } = request.params
      const { before, after, around, limit = CHAT_PAGE_LIMIT } = request.query
      const cursorCount = [before, after, around].filter(
        (cursor) => cursor !== undefined,
      ).length
      if (cursorCount > 1) {
        throw fastify.customErrors.paramsInvalid({ origin: 'chatList' })
      }

      const conversation = await loadReadableConversation(fastify, id, userId)
      const messagesRepository = new ChatMessagesRepository(fastify.db)
      if (around !== undefined) {
        // A message of another conversation must not show that it exists.
        const target = await messagesRepository.findById(around)
        if (target?.conversationId !== conversation.id) {
          throw fastify.customErrors.notFound({ origin: 'chat' })
        }
      }
      const messages = await messagesRepository.findPage(
        conversation.id,
        { before, after, around, limit },
        userId,
      )
      const pins = await new ChatPinsRepository(fastify.db).findForConversation(
        conversation.id,
      )
      return { messages, pins }
    },
  )
}

export default routes
