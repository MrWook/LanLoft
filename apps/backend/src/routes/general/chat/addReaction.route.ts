import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { chatReactionParamsTypebox } from '@repo/shared/src/api/general/chat/chat.schema'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import changeReaction from './helper/changeReaction'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'React to a chat message with an emoji, at most 20 different ones on a message',
    tags: ['chat'],
    params: chatReactionParamsTypebox,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/messages/:messageId/reactions/:emoji',
    {
      schema,
      // Private messages are no admin record
      config: { isPermissionNeeded: true, name: 'chatWrite', audit: false },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { id, messageId, emoji } = request.params
      await changeReaction(
        fastify,
        { conversationId: id, messageId, userId, emoji },
        async (messages) =>
          await messages.addReaction(messageId, userId, emoji),
      )
    },
  )
}

export default routes
